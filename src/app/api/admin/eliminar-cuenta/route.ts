import { NextResponse } from 'next/server'
import { requireSuperusuarioApi } from '@/lib/admin-auth'
import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Tablas que dependen de empresa_id, en el orden en que hay que borrarlas
 * para no chocar con llaves foráneas (liquidaciones y asistencias referencian
 * empleados; movimientos referencia plan_cuentas y periodos; documentos_cv
 * referencia periodos) — se borran explícitamente en este orden en vez de
 * confiar en un ON DELETE CASCADE que pueda o no estar configurado en la
 * base de datos.
 */
const TABLAS_HIJAS_EN_ORDEN = [
  'liquidaciones',
  'asistencias',
  'movimientos',
  'documentos_cv',
  'empleados',
  'plan_cuentas',
  'periodos',
] as const

export async function POST(request: Request) {
  const auth = await requireSuperusuarioApi()
  if (!auth.ok) return auth.response

  const { perfilId, confirmarEmail } = await request.json()
  if (typeof perfilId !== 'string' || typeof confirmarEmail !== 'string') {
    return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 })
  }

  if (perfilId === auth.user.id) {
    return NextResponse.json(
      { error: 'No puedes eliminar tu propia cuenta de superusuario desde aquí' },
      { status: 400 }
    )
  }

  const admin = createAdminClient()

  const { data: perfil, error: errPerfil } = await admin
    .from('perfiles')
    .select('id, email')
    .eq('id', perfilId)
    .single()

  if (errPerfil || !perfil) {
    return NextResponse.json({ error: 'No se encontró esa cuenta' }, { status: 404 })
  }

  if (confirmarEmail.trim().toLowerCase() !== perfil.email.toLowerCase()) {
    return NextResponse.json({ error: 'El correo de confirmación no coincide' }, { status: 400 })
  }

  const { data: empresas } = await admin.from('empresas').select('id').eq('contador_id', perfilId)
  const empresaIds = (empresas ?? []).map((e) => e.id as string)

  if (empresaIds.length > 0) {
    for (const tabla of TABLAS_HIJAS_EN_ORDEN) {
      const { error } = await admin.from(tabla).delete().in('empresa_id', empresaIds)
      if (error) {
        return NextResponse.json(
          { error: `Falló al borrar datos de "${tabla}": ${error.message}` },
          { status: 500 }
        )
      }
    }

    const { error: errEmpresas } = await admin.from('empresas').delete().in('id', empresaIds)
    if (errEmpresas) {
      return NextResponse.json({ error: `Falló al borrar empresas: ${errEmpresas.message}` }, { status: 500 })
    }
  }

  const { error: errPerfilDelete } = await admin.from('perfiles').delete().eq('id', perfilId)
  if (errPerfilDelete) {
    return NextResponse.json({ error: `Falló al borrar el perfil: ${errPerfilDelete.message}` }, { status: 500 })
  }

  const { error: errAuthDelete } = await admin.auth.admin.deleteUser(perfilId)
  if (errAuthDelete) {
    return NextResponse.json(
      {
        error: `Se borraron los datos y el perfil, pero no se pudo eliminar el usuario de autenticación: ${errAuthDelete.message}`,
      },
      { status: 500 }
    )
  }

  return NextResponse.json({ ok: true })
}
