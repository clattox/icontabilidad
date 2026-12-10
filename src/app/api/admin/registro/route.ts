import { NextResponse } from 'next/server'
import { requireSuperusuarioApi } from '@/lib/admin-auth'
import { createAdminClient } from '@/lib/supabase/admin'

/** Actualiza el interruptor de registro (abierto/cerrado, tope de cuentas en prueba y mensaje). */
export async function POST(request: Request) {
  const auth = await requireSuperusuarioApi()
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => ({}))
  const { abierto, max_cuentas_prueba, mensaje } = body as {
    abierto?: unknown
    max_cuentas_prueba?: unknown
    mensaje?: unknown
  }

  if (typeof abierto !== 'boolean') {
    return NextResponse.json({ error: 'Valor de "abierto" inválido' }, { status: 400 })
  }
  let max: number | null = null
  if (max_cuentas_prueba !== null && max_cuentas_prueba !== undefined) {
    if (typeof max_cuentas_prueba !== 'number' || !Number.isInteger(max_cuentas_prueba) || max_cuentas_prueba < 0 || max_cuentas_prueba > 100000) {
      return NextResponse.json({ error: 'El tope debe ser un número entero entre 0 y 100000, o sin tope' }, { status: 400 })
    }
    max = max_cuentas_prueba
  }
  let msg: string | null = null
  if (mensaje !== null && mensaje !== undefined && mensaje !== '') {
    if (typeof mensaje !== 'string' || mensaje.trim().length > 200) {
      return NextResponse.json({ error: 'El mensaje no puede superar 200 caracteres' }, { status: 400 })
    }
    msg = mensaje.trim() || null
  }

  const admin = createAdminClient()
  const { error } = await admin
    .from('registro_config')
    .upsert({
      id: true,
      abierto,
      max_cuentas_prueba: max,
      mensaje: msg,
      updated_at: new Date().toISOString(),
      updated_by: auth.user.id,
    })
  if (error) {
    // Solo lo ve el superusuario: se muestra la causa real para poder diagnosticar.
    const faltaTabla = error.code === 'PGRST205' || error.code === '42P01' || /registro_config/.test(error.message)
    const detalle = `${error.message}${error.code ? ` (${error.code})` : ''}`
    return NextResponse.json(
      {
        error: faltaTabla
          ? `Falta crear la tabla: ejecuta la migración 20261212_registro_config.sql en Supabase. Detalle: ${detalle}`
          : `No se pudo guardar. Detalle: ${detalle}`,
      },
      { status: 500 },
    )
  }
  return NextResponse.json({ ok: true })
}
