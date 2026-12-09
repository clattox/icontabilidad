/**
 * UF y UTM: se guardan en la tabla `indicadores` y se refrescan al leer
 * (si el valor de hoy no está guardado, se consulta mindicador.cl).
 *
 * SOLO server-side: usa el cliente admin para escribir. Se llama desde Server
 * Components de páginas que ya exigen sesión iniciada. Nunca desde 'use client'.
 *
 * Si la API falla, se devuelve el último valor guardado (con su fecha) y
 * `error` explica qué pasó; nunca se inventa un valor.
 */
import { createAdminClient } from '@/lib/supabase/admin'

export const URL_INDICADORES = 'https://mindicador.cl/api'

export interface ValorIndicador {
  /** YYYY-MM-DD */
  fecha: string
  valor: number
  manual: boolean
}

export interface Indicadores {
  uf: ValorIndicador | null
  utm: ValorIndicador | null
  /** Mensaje si no se pudo actualizar desde la API (se muestran los últimos valores guardados). */
  error?: string
}

/** Fecha de hoy en Chile, YYYY-MM-DD. */
export function hoyChile(ahora: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ahora)
}

// Evita golpear la API en cada visita si acaba de fallar o de responder.
let ultimoIntento = 0
const ESPERA_MS = 10 * 60 * 1000

async function leerGuardados(admin: ReturnType<typeof createAdminClient>) {
  const [uf, utm] = await Promise.all(
    (['uf', 'utm'] as const).map((codigo) =>
      admin
        .from('indicadores')
        .select('fecha, valor, manual')
        .eq('codigo', codigo)
        .order('fecha', { ascending: false })
        .limit(1)
        .maybeSingle()
    )
  )
  const convertir = (r: { data: { fecha: string; valor: number | string; manual: boolean } | null }): ValorIndicador | null =>
    r.data ? { fecha: r.data.fecha, valor: Number(r.data.valor), manual: r.data.manual } : null
  return { uf: convertir(uf), utm: convertir(utm) }
}

function estaAlDia(g: { uf: ValorIndicador | null; utm: ValorIndicador | null }, hoy: string): boolean {
  if (!g.uf || !g.utm) return false
  return g.uf.fecha >= hoy && g.utm.fecha.slice(0, 7) >= hoy.slice(0, 7)
}

interface RespuestaApi {
  uf?: { fecha?: string; valor?: number }
  utm?: { fecha?: string; valor?: number }
}

/** Consulta mindicador.cl y guarda UF/UTM (sin pisar valores ingresados a mano). */
async function consultarYGuardar(admin: ReturnType<typeof createAdminClient>): Promise<string | null> {
  let json: RespuestaApi
  try {
    const res = await fetch(URL_INDICADORES, {
      signal: AbortSignal.timeout(6000),
      cache: 'no-store',
    })
    if (!res.ok) return `mindicador.cl respondió con error ${res.status}`
    json = (await res.json()) as RespuestaApi
  } catch {
    return 'No se pudo conectar con mindicador.cl'
  }

  for (const codigo of ['uf', 'utm'] as const) {
    const item = json[codigo]
    const fecha = typeof item?.fecha === 'string' ? item.fecha.slice(0, 10) : ''
    const valor = item?.valor
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0) {
      return `La respuesta de mindicador.cl no trae un valor válido para ${codigo.toUpperCase()}`
    }
    const { data: existente } = await admin
      .from('indicadores')
      .select('manual')
      .eq('codigo', codigo)
      .eq('fecha', fecha)
      .maybeSingle()
    if (existente?.manual) continue // un valor corregido a mano no se pisa
    const { error } = await admin
      .from('indicadores')
      .upsert({ codigo, fecha, valor, manual: false, updated_at: new Date().toISOString() }, { onConflict: 'codigo,fecha' })
    if (error) return `No se pudo guardar ${codigo.toUpperCase()}: ${error.message}`
  }
  return null
}

/**
 * Devuelve UF y UTM vigentes, refrescando desde la API si hace falta.
 * `forzar` ignora la espera entre intentos (botón del superusuario).
 */
export async function obtenerIndicadores(opciones: { forzar?: boolean } = {}): Promise<Indicadores> {
  const admin = createAdminClient()
  const hoy = hoyChile()

  let guardados: Awaited<ReturnType<typeof leerGuardados>>
  try {
    guardados = await leerGuardados(admin)
  } catch {
    return { uf: null, utm: null, error: 'No se pudo leer la tabla de indicadores (¿se corrió la migración?)' }
  }

  if (estaAlDia(guardados, hoy) && !opciones.forzar) return guardados

  const ahora = Date.now()
  if (!opciones.forzar && ahora - ultimoIntento < ESPERA_MS) return guardados
  ultimoIntento = ahora

  const error = await consultarYGuardar(admin)
  const actualizados = await leerGuardados(admin).catch(() => guardados)
  return error ? { ...actualizados, error } : actualizados
}
