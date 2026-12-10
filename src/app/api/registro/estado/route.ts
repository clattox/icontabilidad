import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { leerEstadoRegistro, MENSAJE_REGISTRO_CERRADO } from '@/lib/registro'

export const dynamic = 'force-dynamic'

/**
 * Público: dice si hoy se puede crear una cuenta, para mostrar un aviso amable
 * en la pantalla de registro. No expone conteos ni el tope. La restricción
 * real la aplica la base de datos.
 */
export async function GET() {
  try {
    const estado = await leerEstadoRegistro(createAdminClient())
    return NextResponse.json({
      abierto: estado.puedeRegistrarse,
      mensaje: estado.puedeRegistrarse ? null : estado.mensaje?.trim() || MENSAJE_REGISTRO_CERRADO,
    })
  } catch {
    return NextResponse.json({ abierto: true, mensaje: null })
  }
}
