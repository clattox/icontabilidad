/**
 * UF, UTM, dólar y euro: se guardan en la tabla `indicadores` y se refrescan al
 * leer (si falta el valor de hoy de la UF o el de este mes de la UTM, se consulta
 * la fuente). Dólar y euro son solo informativos.
 *
 * Fuentes, en este orden: findic.cl (declara que los datos vienen del Banco Central)
 * y, si falla para algún indicador, mindicador.cl. Ver "Fuentes" en el panel.
 *
 * SOLO server-side: usa el cliente admin para escribir. Se llama desde Server
 * Components de páginas que ya exigen sesión iniciada. Nunca desde 'use client'.
 *
 * Si ninguna fuente responde, se devuelve el último valor guardado (con su fecha)
 * y `error` explica qué pasó; nunca se inventa un valor.
 */
import { createAdminClient } from '@/lib/supabase/admin'

export const CODIGOS = ['uf', 'utm', 'dolar', 'euro'] as const
export type CodigoIndicador = (typeof CODIGOS)[number]

export const URL_FINDIC = 'https://findic.cl/api'
export const URL_MINDICADOR = 'https://mindicador.cl/api'

export interface ValorIndicador {
  /** YYYY-MM-DD */
  fecha: string
  valor: number
  manual: boolean
  fuente: string | null
  /** Valor del dato guardado inmediatamente anterior (para mostrar si sube o baja). */
  anterior: { fecha: string; valor: number } | null
}

export type Indicadores = Record<CodigoIndicador, ValorIndicador | null> & {
  /** Mensaje si no se pudo actualizar algún indicador (se muestran los últimos valores guardados). */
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

// Evita golpear las APIs en cada visita si acaban de fallar o de responder.
let ultimoIntento = 0
const ESPERA_MS = 10 * 60 * 1000

type Admin = ReturnType<typeof createAdminClient>
type Dato = { fecha: string; valor: number; previo?: { fecha: string; valor: number } }

async function leerGuardados(admin: Admin): Promise<Record<CodigoIndicador, ValorIndicador | null>> {
  const filas = await Promise.all(
    CODIGOS.map((codigo) =>
      admin
        .from('indicadores')
        .select('fecha, valor, manual, fuente')
        .eq('codigo', codigo)
        .order('fecha', { ascending: false })
        .limit(2)
    )
  )
  const salida = {} as Record<CodigoIndicador, ValorIndicador | null>
  CODIGOS.forEach((codigo, i) => {
    const lista = (filas[i].data ?? []) as { fecha: string; valor: number | string; manual: boolean; fuente: string | null }[]
    const d = lista[0]
    const p = lista[1]
    salida[codigo] = d
      ? {
          fecha: d.fecha,
          valor: Number(d.valor),
          manual: d.manual,
          fuente: d.fuente ?? null,
          anterior: p ? { fecha: p.fecha, valor: Number(p.valor) } : null,
        }
      : null
  })
  return salida
}

function estaAlDia(g: Record<CodigoIndicador, ValorIndicador | null>, hoy: string): boolean {
  if (!g.uf || !g.utm || !g.dolar || !g.euro) return false
  return g.uf.fecha >= hoy && g.utm.fecha.slice(0, 7) >= hoy.slice(0, 7)
}

function datoValido(fecha: unknown, valor: unknown): Dato | null {
  if (typeof fecha !== 'string') return null
  const f = fecha.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return null
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0) return null
  return { fecha: f, valor }
}

/** findic.cl/api/{codigo}: serie con { fecha, valor }; se toma el dato más reciente que no sea futuro. */
async function desdeFindic(codigo: CodigoIndicador, hoy: string): Promise<Dato | null> {
  try {
    const res = await fetch(`${URL_FINDIC}/${codigo}`, { signal: AbortSignal.timeout(4000), cache: 'no-store' })
    if (!res.ok) return null
    const json = (await res.json()) as { serie?: { fecha?: unknown; valor?: unknown }[] }
    const datos = (json.serie ?? [])
      .map((item) => datoValido(item.fecha, item.valor))
      .filter((d): d is { fecha: string; valor: number } => d != null && d.fecha <= hoy)
      .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
    if (datos.length === 0) return null
    return { ...datos[0], previo: datos[1] }
  } catch {
    return null
  }
}

/** mindicador.cl/api: un solo llamado con todos los indicadores. */
async function desdeMindicador(hoy: string): Promise<Partial<Record<CodigoIndicador, Dato>>> {
  try {
    const res = await fetch(URL_MINDICADOR, { signal: AbortSignal.timeout(4000), cache: 'no-store' })
    if (!res.ok) return {}
    const json = (await res.json()) as Record<string, { fecha?: unknown; valor?: unknown } | undefined>
    const salida: Partial<Record<CodigoIndicador, Dato>> = {}
    for (const codigo of CODIGOS) {
      const d = datoValido(json[codigo]?.fecha, json[codigo]?.valor)
      if (d && d.fecha <= hoy) salida[codigo] = d
    }
    return salida
  } catch {
    return {}
  }
}

/** Consulta las fuentes y guarda (sin pisar valores ingresados a mano). Devuelve un mensaje si algo falló. */
async function consultarYGuardar(admin: Admin, hoy: string): Promise<string | null> {
  const obtenidos: Partial<Record<CodigoIndicador, Dato & { fuente: string }>> = {}

  const respuestas = await Promise.all(CODIGOS.map((c) => desdeFindic(c, hoy)))
  CODIGOS.forEach((c, i) => {
    const d = respuestas[i]
    if (d) obtenidos[c] = { ...d, fuente: 'findic.cl' }
  })

  const faltan = CODIGOS.filter((c) => !obtenidos[c])
  if (faltan.length > 0) {
    const resp = await desdeMindicador(hoy)
    for (const c of faltan) {
      const d = resp[c]
      if (d) obtenidos[c] = { ...d, fuente: 'mindicador.cl' }
    }
  }

  const sinDato = CODIGOS.filter((c) => !obtenidos[c])
  let errorGuardado: string | null = null
  for (const codigo of CODIGOS) {
    const d = obtenidos[codigo]
    if (!d) continue
    // Se guarda también el dato anterior (si la fuente lo trae) para poder mostrar si sube o baja.
    const filas = [{ fecha: d.fecha, valor: d.valor }, ...(d.previo ? [d.previo] : [])]
    for (const f of filas) {
      const { data: existente } = await admin
        .from('indicadores')
        .select('manual')
        .eq('codigo', codigo)
        .eq('fecha', f.fecha)
        .maybeSingle()
      if (existente?.manual) continue // un valor corregido a mano no se pisa
      const { error } = await admin
        .from('indicadores')
        .upsert(
          { codigo, fecha: f.fecha, valor: f.valor, manual: false, fuente: d.fuente, updated_at: new Date().toISOString() },
          { onConflict: 'codigo,fecha' }
        )
      if (error) errorGuardado = `No se pudo guardar ${codigo.toUpperCase()}: ${error.message}`
    }
  }

  if (errorGuardado) return errorGuardado
  if (sinDato.length > 0) {
    return `No se pudo obtener ${sinDato.map((c) => c.toUpperCase()).join(', ')} ni desde findic.cl ni desde mindicador.cl`
  }
  return null
}

/**
 * Devuelve los indicadores vigentes, refrescando desde las fuentes si hace falta.
 * `forzar` ignora la espera entre intentos (botón del superusuario).
 */
export async function obtenerIndicadores(opciones: { forzar?: boolean } = {}): Promise<Indicadores> {
  const vacio: Indicadores = { uf: null, utm: null, dolar: null, euro: null }
  let admin: Admin
  try {
    admin = createAdminClient()
  } catch {
    return { ...vacio, error: 'Falta la configuración del servidor para guardar indicadores' }
  }
  const hoy = hoyChile()

  let guardados: Record<CodigoIndicador, ValorIndicador | null>
  try {
    guardados = await leerGuardados(admin)
  } catch {
    return { ...vacio, error: 'No se pudo leer la tabla de indicadores (¿se corrió la migración?)' }
  }

  if (estaAlDia(guardados, hoy) && !opciones.forzar) return guardados

  const ahora = Date.now()
  if (!opciones.forzar && ahora - ultimoIntento < ESPERA_MS) return guardados
  ultimoIntento = ahora

  const error = await consultarYGuardar(admin, hoy)
  const actualizados = await leerGuardados(admin).catch(() => guardados)
  return error ? { ...actualizados, error } : actualizados
}
