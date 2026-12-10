'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Download, Loader2, Trash2 } from 'lucide-react'

/**
 * Datos de la empresa: respaldo descargable (recomendado, sin borrar nada) y "zona de peligro",
 * que borra todos los datos cargados para empezar de cero. El borrado exige escribir el nombre
 * exacto de la empresa y haber descargado el respaldo (o declarar que se sigue sin él).
 */
export default function VaciarEmpresa({
  empresaId,
  razonSocial,
  entre,
}: {
  empresaId: string
  razonSocial: string
  /** Se muestra entre el bloque de respaldo y la zona de peligro (aquí va "Restaurar respaldo"). */
  entre?: React.ReactNode
}) {
  const router = useRouter()
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState('')
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [listo, setListo] = useState(false)
  const [descargando, setDescargando] = useState(false)
  const [errorRespaldo, setErrorRespaldo] = useState<string | null>(null)
  const [respaldado, setRespaldado] = useState(false)
  const [sinRespaldo, setSinRespaldo] = useState(false)

  const coincide = texto.trim() === razonSocial.trim()
  const puedeBorrar = coincide && (respaldado || sinRespaldo)

  async function descargarRespaldo(): Promise<boolean> {
    setDescargando(true)
    setErrorRespaldo(null)
    try {
      const res = await fetch(`/api/empresas/${empresaId}/respaldo`)
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setErrorRespaldo(data.error ?? 'No se pudo generar el respaldo. Inténtalo de nuevo.')
        return false
      }
      const blob = await res.blob()
      const nombre = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'Respaldo.json'
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = nombre
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      setRespaldado(true)
      return true
    } catch {
      setErrorRespaldo('No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.')
      return false
    } finally {
      setDescargando(false)
    }
  }

  async function vaciar() {
    if (!puedeBorrar || cargando) return
    setCargando(true)
    setError(null)
    try {
      const res = await fetch(`/api/empresas/${empresaId}/vaciar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmar: texto }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? 'No se pudo borrar. Inténtalo de nuevo.')
        return
      }
      setListo(true)
      setAbierto(false)
      setTexto('')
      setRespaldado(false)
      setSinRespaldo(false)
      router.refresh()
    } catch {
      setError('No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.')
    } finally {
      setCargando(false)
    }
  }

  return (
    <>
    <div className="mt-8 rounded-card border border-border bg-surface p-6 print:hidden">
      <h2 className="flex items-center gap-2 font-semibold text-ink">
        <Download className="h-4 w-4 text-muted" />
        Respaldo de la empresa
      </h2>
      <p className="mt-1 text-sm text-muted">
        Descarga una copia de todos los datos de esta empresa (documentos, asientos, plan de cuentas, trabajadores y
        liquidaciones) en un archivo. Te recomendamos hacerlo con regularidad y guardarlo fuera de la app, por ejemplo
        en tu computador o en tu nube.
      </p>
      <button
        type="button"
        onClick={descargarRespaldo}
        disabled={descargando}
        className="mt-4 inline-flex items-center gap-2 rounded-control border border-nubi bg-nubi px-4 py-2 text-sm font-medium text-white
          hover:bg-nubi-hover disabled:opacity-60 transition-colors
          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
      >
        {descargando ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Download className="h-4 w-4" />}
        Descargar respaldo
      </button>
      {errorRespaldo && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {errorRespaldo}
        </p>
      )}
    </div>

    {entre}

    <div className="mt-6 rounded-card border border-danger/25 bg-danger/[0.04] p-6 print:hidden">
      <h2 className="flex items-center gap-2 font-semibold text-danger">
        <AlertTriangle className="h-4 w-4" />
        Zona de peligro
      </h2>
      <p className="mt-1 text-sm text-muted">
        Borra todos los datos cargados de esta empresa para empezar de cero con datos reales.
      </p>

      {listo && (
        <p role="status" className="mt-3 text-sm text-success">
          Listo: los datos de la empresa fueron borrados.
        </p>
      )}

      {!abierto ? (
        <button
          type="button"
          onClick={() => {
            setAbierto(true)
            setListo(false)
          }}
          className="mt-4 inline-flex items-center gap-2 rounded-control border border-danger/40 bg-surface px-4 py-2 text-sm font-medium text-danger
            hover:bg-danger/[0.06] transition-colors
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
        >
          <Trash2 className="h-4 w-4" />
          Borrar todos los datos de la empresa
        </button>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="rounded-control border border-danger/25 bg-surface p-4 text-sm text-ink">
            <p className="font-medium">Esto no se puede deshacer. Se borra:</p>
            <ul className="mt-1 list-disc pl-5 text-muted">
              <li>Todos los movimientos, asientos y saldos iniciales (Caja, Diario, Mayor, Balance)</li>
              <li>Todos los documentos del Libro de Compras y Ventas y sus pagos</li>
              <li>Trabajadores, liquidaciones y asistencia</li>
              <li>Las marcas de F29 declarado</li>
            </ul>
            <p className="mt-2 font-medium">Se conserva:</p>
            <ul className="mt-1 list-disc pl-5 text-muted">
              <li>La empresa (nombre, RUT y demás datos), su Plan de Cuentas y sus años contables</li>
            </ul>
          </div>

          <div className="rounded-control border border-border bg-surface p-4 text-sm text-ink">
            <p className="font-medium">Antes de borrar, descarga un respaldo</p>
            <p className="mt-1 text-muted">
              No hay papelera: lo borrado no se puede recuperar. Con el respaldo conservas una copia de todo.
            </p>
            <button
              type="button"
              onClick={descargarRespaldo}
              disabled={descargando}
              className="mt-3 inline-flex items-center gap-2 rounded-control border border-nubi bg-nubi px-3 py-1.5 text-sm font-medium text-white
                hover:bg-nubi-hover disabled:opacity-60 transition-colors
                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
            >
              {descargando ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Download className="h-4 w-4" />}
              {respaldado ? 'Descargar de nuevo' : 'Descargar respaldo'}
            </button>
            {respaldado && (
              <span role="status" className="ml-3 text-success">
                Respaldo descargado
              </span>
            )}
            {errorRespaldo && (
              <p role="alert" className="mt-2 text-danger">
                {errorRespaldo}
              </p>
            )}
            {!respaldado && (
              <label className="mt-3 flex items-start gap-2 text-muted">
                <input
                  type="checkbox"
                  checked={sinRespaldo}
                  onChange={(e) => setSinRespaldo(e.target.checked)}
                  className="mt-0.5"
                />
                <span>Entiendo que no hay forma de recuperar los datos y quiero continuar sin descargar el respaldo.</span>
              </label>
            )}
          </div>

          <label className="block text-sm text-ink">
            Para confirmar, escribe el nombre exacto de la empresa:{' '}
            <strong className="select-all">{razonSocial}</strong>
            <input
              type="text"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              autoComplete="off"
              className="mt-1.5 block w-full max-w-md rounded-control border border-border bg-surface px-3 py-2 text-sm text-ink
                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
            />
          </label>

          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={vaciar}
              disabled={!puedeBorrar || cargando}
              className="inline-flex items-center gap-2 rounded-control bg-danger px-4 py-2 text-sm font-medium text-white
                hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 transition-opacity
                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
            >
              {cargando ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Trash2 className="h-4 w-4" />}
              Borrar definitivamente
            </button>
            <button
              type="button"
              onClick={() => {
                setAbierto(false)
                setTexto('')
                setError(null)
                setSinRespaldo(false)
              }}
              disabled={cargando}
              className="rounded-control border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-background transition-colors
                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
    </>
  )
}
