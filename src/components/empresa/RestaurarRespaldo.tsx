'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Loader2, Upload } from 'lucide-react'

const TABLAS = [
  'periodos',
  'plan_cuentas',
  'empleados',
  'documentos_cv',
  'pagos_cv',
  'movimientos',
  'f29_declarados',
  'liquidaciones',
  'asistencias',
] as const
type Tabla = (typeof TABLAS)[number]
type Fila = Record<string, unknown>

const ETIQUETAS: Record<Tabla, string> = {
  periodos: 'Períodos',
  plan_cuentas: 'Cuentas',
  empleados: 'Trabajadores',
  documentos_cv: 'Documentos de compras y ventas',
  pagos_cv: 'Pagos',
  movimientos: 'Líneas de asiento',
  f29_declarados: 'F29 marcados',
  liquidaciones: 'Liquidaciones',
  asistencias: 'Asistencias',
}

// Columna que apunta a otra tabla del respaldo: los IDs se renuevan y se reconectan.
const REFERENCIAS: Partial<Record<Tabla, Record<string, Tabla>>> = {
  documentos_cv: { periodo_id: 'periodos', cuenta_id: 'plan_cuentas' },
  pagos_cv: { documento_id: 'documentos_cv' },
  movimientos: {
    periodo_id: 'periodos',
    cuenta_id: 'plan_cuentas',
    documento_cv_id: 'documentos_cv',
    pago_cv_id: 'pagos_cv',
  },
  f29_declarados: { periodo_id: 'periodos' },
  liquidaciones: { empleado_id: 'empleados', periodo_id: 'periodos' },
  asistencias: { empleado_id: 'empleados' },
}

const TAMANO_LOTE = 500
const normalizarRut = (r: unknown) => String(r ?? '').replace(/[^0-9kK]/g, '').toLowerCase()
const fmt = (n: number) => n.toLocaleString('es-CL')

interface Preparado {
  nombreArchivo: string
  razonSocial: string
  rut: string
  fecha: string
  filas: Record<Tabla, Fila[]>
}

async function llamar(empresaId: string, cuerpo: Record<string, unknown>) {
  const res = await fetch(`/api/empresas/${empresaId}/restaurar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? 'Error inesperado al restaurar.')
  return data
}

/**
 * Lee el archivo y, SIN tocar la base, lo valida y le renueva los IDs (las referencias entre
 * tablas se reconectan). Devuelve las filas listas para insertar o lanza un error en español.
 */
function prepararArchivo(texto: string, nombreArchivo: string, rutEmpresa: string): Preparado {
  let datos: Record<string, unknown>
  try {
    datos = JSON.parse(texto)
  } catch {
    throw new Error('El archivo no es un respaldo válido (no se pudo leer).')
  }
  if (datos?.app !== 'iContabilidad') throw new Error('El archivo no es un respaldo de iContabilidad.')
  if (datos.formato !== 1) throw new Error('Este respaldo tiene un formato que esta versión no reconoce.')
  const emp = datos.empresa as Fila | undefined
  if (!emp || typeof emp !== 'object') throw new Error('El respaldo no trae los datos de la empresa.')
  if (normalizarRut(emp.rut) !== normalizarRut(rutEmpresa)) {
    throw new Error(
      `El RUT del respaldo (${String(emp.rut)}) no coincide con el de esta empresa (${rutEmpresa}). Solo se puede restaurar en la empresa de origen.`
    )
  }

  const origen = {} as Record<Tabla, Fila[]>
  for (const t of TABLAS) {
    const v = datos[t]
    if (v === undefined) {
      origen[t] = []
      continue
    }
    if (!Array.isArray(v) || v.some((f) => !f || typeof f !== 'object' || typeof (f as Fila).id !== 'string')) {
      throw new Error(`El respaldo está dañado: la sección "${ETIQUETAS[t]}" no es válida.`)
    }
    origen[t] = v as Fila[]
  }

  // IDs nuevos para cada fila.
  const nuevoId = {} as Record<Tabla, Map<string, string>>
  for (const t of TABLAS) {
    nuevoId[t] = new Map(origen[t].map((f) => [f.id as string, crypto.randomUUID()]))
    if (nuevoId[t].size !== origen[t].length) throw new Error(`El respaldo está dañado: IDs repetidos en "${ETIQUETAS[t]}".`)
  }
  const asientos = new Map<string, string>()

  const filas = {} as Record<Tabla, Fila[]>
  for (const t of TABLAS) {
    const refs = REFERENCIAS[t] ?? {}
    filas[t] = origen[t].map((f) => {
      const nueva: Fila = { ...f, id: nuevoId[t].get(f.id as string)! }
      for (const [col, destino] of Object.entries(refs)) {
        const viejo = f[col]
        if (viejo === null || viejo === undefined) continue
        const nuevo = nuevoId[destino].get(String(viejo))
        if (!nuevo) {
          throw new Error(`El respaldo está incompleto: en "${ETIQUETAS[t]}" hay una referencia a datos que no están en el archivo.`)
        }
        nueva[col] = nuevo
      }
      if (t === 'movimientos' && typeof f.asiento_id === 'string') {
        if (!asientos.has(f.asiento_id)) asientos.set(f.asiento_id, crypto.randomUUID())
        nueva.asiento_id = asientos.get(f.asiento_id)
      }
      return nueva
    })
  }

  return {
    nombreArchivo,
    razonSocial: String(emp.razon_social ?? ''),
    rut: String(emp.rut ?? ''),
    fecha: typeof datos.generado === 'string' ? datos.generado.slice(0, 10) : '',
    filas,
  }
}

/**
 * Restaurar respaldo: solo disponible con la empresa vacía (después de "Borrar todos los datos").
 * Si algo falla a mitad de camino, la empresa se deja otra vez sin datos.
 */
export default function RestaurarRespaldo({
  empresaId,
  rutEmpresa,
  vacia,
}: {
  empresaId: string
  rutEmpresa: string
  vacia: boolean
}) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [preparado, setPreparado] = useState<Preparado | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [trabajando, setTrabajando] = useState(false)
  const [progreso, setProgreso] = useState('')
  const [resultado, setResultado] = useState<string | null>(null)

  async function alElegirArchivo(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    setError(null)
    setResultado(null)
    setPreparado(null)
    if (!archivo) return
    try {
      setPreparado(prepararArchivo(await archivo.text(), archivo.name, rutEmpresa))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo leer el archivo.')
    }
  }

  async function restaurar() {
    if (!preparado) return
    setTrabajando(true)
    setError(null)
    setResultado(null)
    let iniciada = false
    try {
      setProgreso('Preparando la empresa…')
      await llamar(empresaId, { accion: 'iniciar', rut: preparado.rut })
      iniciada = true

      for (const t of TABLAS) {
        const filas = preparado.filas[t]
        for (let i = 0; i < filas.length; i += TAMANO_LOTE) {
          setProgreso(`Cargando ${ETIQUETAS[t].toLowerCase()}… ${fmt(Math.min(i + TAMANO_LOTE, filas.length))} de ${fmt(filas.length)}`)
          await llamar(empresaId, { accion: 'lote', tabla: t, filas: filas.slice(i, i + TAMANO_LOTE) })
        }
      }

      setProgreso('Verificando que todo quedó igual…')
      const v = await llamar(empresaId, { accion: 'verificar' })
      const diferencias: string[] = []
      for (const t of TABLAS) {
        if ((v.conteos?.[t] ?? 0) !== preparado.filas[t].length) {
          diferencias.push(`${ETIQUETAS[t]}: el archivo tiene ${fmt(preparado.filas[t].length)} y quedaron ${fmt(v.conteos?.[t] ?? 0)}`)
        }
      }
      const suma = (col: 'debe' | 'haber') => preparado.filas.movimientos.reduce((a, f) => a + (Number(f[col]) || 0), 0)
      if (Math.round(suma('debe')) !== Math.round(v.debe) || Math.round(suma('haber')) !== Math.round(v.haber)) {
        diferencias.push('Los totales de Debe y Haber no coinciden con los del archivo')
      }
      if (diferencias.length > 0) {
        throw new Error(`La verificación encontró diferencias: ${diferencias.join('; ')}.`)
      }

      setResultado(
        `Respaldo restaurado y verificado: ${fmt(preparado.filas.documentos_cv.length)} documentos, ${fmt(
          preparado.filas.movimientos.length
        )} líneas de asiento, ${fmt(preparado.filas.plan_cuentas.length)} cuentas. Los totales de Debe y Haber coinciden con el archivo.`
      )
      setPreparado(null)
      router.refresh()
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Error inesperado al restaurar.'
      if (iniciada) {
        try {
          setProgreso('Algo falló: deshaciendo lo cargado…')
          await llamar(empresaId, { accion: 'revertir' })
          msg += ' Se deshizo lo cargado y la empresa quedó sin datos; puedes volver a intentarlo con el mismo archivo.'
        } catch {
          msg += ' Además no se pudo deshacer lo cargado: no cargues datos nuevos y avísanos.'
        }
      }
      setError(msg)
      router.refresh()
    } finally {
      setTrabajando(false)
      setProgreso('')
    }
  }

  return (
    <div className="mt-6 rounded-card border border-border bg-surface p-6 print:hidden">
      <h2 className="flex items-center gap-2 font-semibold text-ink">
        <Upload className="h-4 w-4 text-muted" />
        Restaurar respaldo
      </h2>
      <p className="mt-1 text-sm text-muted">
        Carga en esta empresa un archivo de respaldo descargado antes. Solo funciona con la empresa vacía y con el
        respaldo de la misma empresa (mismo RUT). Para dejarla vacía usa &quot;Borrar todos los datos&quot;.
      </p>

      {!vacia && !resultado ? (
        <p className="mt-3 text-sm text-muted">
          Esta empresa ya tiene datos, así que no se puede restaurar encima. Primero descarga un respaldo y luego borra los datos.
        </p>
      ) : !vacia ? null : (
        <>
          <input ref={inputRef} type="file" accept=".json,application/json" className="hidden" onChange={alElegirArchivo} />
          {!preparado && (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={trabajando}
              className="mt-4 inline-flex items-center gap-2 rounded-control border border-nubi bg-nubi px-4 py-2 text-sm font-medium text-white
                hover:bg-nubi-hover disabled:opacity-60 transition-colors
                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
            >
              <Upload className="h-4 w-4" />
              Elegir archivo de respaldo
            </button>
          )}

          {preparado && (
            <div className="mt-4 rounded-control border border-border p-4 text-sm text-ink">
              <p className="font-medium">
                {preparado.razonSocial} · {preparado.rut}
                {preparado.fecha && <span className="font-normal text-muted"> · respaldo del {preparado.fecha}</span>}
              </p>
              <p className="mt-1 text-muted">Archivo: {preparado.nombreArchivo}</p>
              <ul className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                {TABLAS.filter((t) => preparado.filas[t].length > 0).map((t) => (
                  <li key={t} className="flex justify-between gap-4">
                    <span className="text-muted">{ETIQUETAS[t]}</span>
                    <span className="tabular-nums">{fmt(preparado.filas[t].length)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={restaurar}
                  disabled={trabajando}
                  className="inline-flex items-center gap-2 rounded-control border border-brand bg-brand px-4 py-2 text-sm font-medium text-white
                    hover:bg-brand-hover disabled:opacity-60 transition-colors
                    focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                >
                  {trabajando && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
                  Restaurar estos datos
                </button>
                <button
                  type="button"
                  onClick={() => setPreparado(null)}
                  disabled={trabajando}
                  className="rounded-control border border-border px-4 py-2 text-sm text-ink hover:bg-background disabled:opacity-60 transition-colors"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {progreso && (
        <p role="status" className="mt-3 text-sm text-muted">
          {progreso}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
      {resultado && (
        <p role="status" className="mt-3 flex items-start gap-2 text-sm text-success">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          {resultado}
        </p>
      )}
    </div>
  )
}
