'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'

const CLASE_INPUT = `w-full border border-border rounded-control px-3 py-2 bg-surface text-ink text-sm
  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]`

interface Props {
  /** false si la tabla registro_config todavía no existe (migración sin ejecutar). */
  disponible: boolean
  abierto: boolean
  maxCuentasPrueba: number | null
  mensaje: string
  enPrueba: number
  puedeRegistrarse: boolean
}

export default function RegistroPanel(props: Props) {
  const router = useRouter()
  const [abierto, setAbierto] = useState(props.abierto)
  const [sinTope, setSinTope] = useState(props.maxCuentasPrueba === null)
  const [max, setMax] = useState<number>(props.maxCuentasPrueba ?? 50)
  const [mensaje, setMensaje] = useState(props.mensaje)
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)

  async function guardar() {
    setGuardando(true)
    setAviso(null)
    try {
      const res = await fetch('/api/admin/registro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          abierto,
          max_cuentas_prueba: sinTope ? null : max,
          mensaje: mensaje.trim() || null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (data?.requiere2fa) {
          router.push('/dashboard/perfil/verificar-2fa?next=/dashboard/admin')
          return
        }
        throw new Error(data?.error || 'No se pudo guardar')
      }
      setAviso({ tipo: 'ok', texto: 'Cambios guardados' })
      router.refresh()
    } catch (e) {
      setAviso({ tipo: 'error', texto: e instanceof Error ? e.message : 'No se pudo guardar' })
    } finally {
      setGuardando(false)
    }
  }

  const cuposTexto = props.maxCuentasPrueba === null
    ? `${props.enPrueba} cuenta(s) en prueba, sin tope`
    : `${props.enPrueba} de ${props.maxCuentasPrueba} cuentas en prueba`

  return (
    <section className="bg-surface border border-border rounded-card p-5 mb-8" aria-labelledby="titulo-registro">
      <h2 id="titulo-registro" className="text-base font-semibold text-ink mb-1">Registro de cuentas nuevas</h2>

      {!props.disponible ? (
        <p className="text-sm text-muted">
          Falta ejecutar la migración <code>20261212_registro_config.sql</code> en Supabase para habilitar este control.
          Mientras tanto el registro está abierto y sin tope.
        </p>
      ) : (
        <>
          <p className="text-sm text-muted mb-4">
            Hoy: <strong className="text-ink">{props.puedeRegistrarse ? 'se aceptan cuentas nuevas' : 'registro bloqueado'}</strong>
            {' · '}{cuposTexto}. Cuentan todas las cuentas en plan Prueba, también las vencidas.
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex items-center gap-3 text-sm text-ink sm:col-span-2">
              <input
                type="checkbox"
                checked={abierto}
                onChange={(e) => setAbierto(e.target.checked)}
                className="h-4 w-4"
              />
              Registro abierto
              <span className="text-muted">(desmárcalo para cerrar las altas de golpe)</span>
            </label>

            <div className="text-sm">
              <span className="block text-muted mb-1">Máximo de cuentas en prueba</span>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={0}
                  max={100000}
                  value={max}
                  disabled={sinTope}
                  onChange={(e) => setMax(Number(e.target.value))}
                  aria-label="Máximo de cuentas en prueba"
                  className={`${CLASE_INPUT} max-w-[8rem] disabled:opacity-50`}
                />
                <label className="flex items-center gap-2 text-ink">
                  <input type="checkbox" checked={sinTope} onChange={(e) => setSinTope(e.target.checked)} className="h-4 w-4" />
                  Sin tope
                </label>
              </div>
            </div>

            <label className="text-sm">
              <span className="block text-muted mb-1">Mensaje cuando esté cerrado (opcional, máx. 200)</span>
              <input
                type="text"
                value={mensaje}
                maxLength={200}
                onChange={(e) => setMensaje(e.target.value)}
                placeholder="Por ahora no estamos aceptando cuentas nuevas…"
                className={CLASE_INPUT}
              />
            </label>
          </div>

          <p className="text-xs text-muted mt-4">
            Mientras esté cerrado o sin cupos, tampoco se pueden crear usuarios a mano desde Supabase: abre el registro
            o sube el tope un momento si necesitas invitar a alguien.
          </p>

          <div className="flex items-center gap-3 mt-4">
            <button
              onClick={guardar}
              disabled={guardando}
              className="inline-flex items-center gap-2 rounded-control bg-brand px-3 py-2 text-sm font-medium text-white
                hover:opacity-90 disabled:opacity-50 transition
                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
            >
              {guardando && <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />}
              Guardar
            </button>
            {aviso && (
              <span role="status" className={`text-sm ${aviso.tipo === 'ok' ? 'text-ink' : 'text-red-700'}`}>
                {aviso.texto}
              </span>
            )}
          </div>
        </>
      )}
    </section>
  )
}
