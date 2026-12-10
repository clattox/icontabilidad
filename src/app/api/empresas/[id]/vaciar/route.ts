import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Borra TODOS los datos cargados de UNA empresa (movimientos, documentos, pagos,
 * trabajadores, liquidaciones, asistencias y F29 marcados) para empezar de cero con
 * datos reales. Conserva la empresa, su plan de cuentas y sus períodos.
 * No se puede deshacer. Solo la puede ejecutar el contador dueño de la empresa y
 * exige escribir el nombre exacto de la empresa.
 *
 * Orden: primero lo que referencia a otras tablas (movimientos → pagos → documentos;
 * liquidaciones y asistencias → empleados), sin depender de ON DELETE CASCADE.
 */
const TABLAS_EN_ORDEN = [
  'movimientos',
  'pagos_cv',
  'documentos_cv',
  'f29_declarados',
  'liquidaciones',
  'asistencias',
  'empleados',
] as const

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  let confirmar: unknown
  try {
    ;({ confirmar } = await request.json())
  } catch {
    return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 })
  }
  if (typeof confirmar !== 'string') return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 })

  // Con el cliente del usuario: RLS solo devuelve la empresa si es suya.
  const { data: empresa } = await supabase.from('empresas').select('id, razon_social, contador_id').eq('id', id).single()
  if (!empresa || empresa.contador_id !== user.id) {
    return NextResponse.json({ error: 'No se encontró la empresa' }, { status: 404 })
  }
  if (confirmar.trim() !== String(empresa.razon_social).trim()) {
    return NextResponse.json({ error: 'El nombre escrito no coincide con el de la empresa' }, { status: 400 })
  }

  const admin = createAdminClient()
  for (const tabla of TABLAS_EN_ORDEN) {
    const { error } = await admin.from(tabla).delete().eq('empresa_id', id)
    if (error) {
      return NextResponse.json(
        { error: `Falló al borrar "${tabla}": ${error.message}. Lo ya borrado no se puede recuperar; vuelve a intentarlo.` },
        { status: 500 }
      )
    }
  }
  return NextResponse.json({ ok: true })
}
