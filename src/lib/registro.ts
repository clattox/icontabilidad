import type { SupabaseClient } from '@supabase/supabase-js'

export const MENSAJE_REGISTRO_CERRADO =
  'Por ahora no estamos aceptando cuentas nuevas. Vuelve a intentarlo más adelante.'

export interface EstadoRegistro {
  /** Interruptor manual del superusuario. */
  abierto: boolean
  /** Tope de cuentas en plan 'trial'; null = sin tope. */
  maxCuentasPrueba: number | null
  /** Mensaje opcional que se muestra cuando el registro está cerrado. */
  mensaje: string | null
  /** Cuentas actualmente en plan 'trial'. */
  enPrueba: number
  /** true si hoy se puede crear una cuenta (abierto y con cupos). */
  puedeRegistrarse: boolean
  updatedAt: string | null
}

/**
 * Lee el estado del registro con un cliente de servidor (service role).
 * Falla "abierto": si la tabla no existe todavía (migración sin ejecutar) o
 * hay un error de lectura, devuelve abierto para no bloquear el registro por
 * un problema de configuración. La restricción real vive en el trigger de la
 * base de datos (verificar_registro_abierto).
 */
export async function leerEstadoRegistro(admin: SupabaseClient): Promise<EstadoRegistro> {
  const porDefecto: EstadoRegistro = {
    abierto: true,
    maxCuentasPrueba: null,
    mensaje: null,
    enPrueba: 0,
    puedeRegistrarse: true,
    updatedAt: null,
  }

  const { data: cfg, error } = await admin
    .from('registro_config')
    .select('abierto, max_cuentas_prueba, mensaje, updated_at')
    .eq('id', true)
    .maybeSingle()
  if (error || !cfg) return porDefecto

  const { count } = await admin
    .from('perfiles')
    .select('id', { count: 'exact', head: true })
    .eq('plan', 'trial')

  const enPrueba = count ?? 0
  const max = cfg.max_cuentas_prueba as number | null
  const hayCupos = max === null || enPrueba < max
  return {
    abierto: !!cfg.abierto,
    maxCuentasPrueba: max,
    mensaje: (cfg.mensaje as string | null) ?? null,
    enPrueba,
    puedeRegistrarse: !!cfg.abierto && hayCupos,
    updatedAt: (cfg.updated_at as string | null) ?? null,
  }
}
