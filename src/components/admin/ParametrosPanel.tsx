'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, RefreshCw } from 'lucide-react'
import { DEFINICIONES, type FilaParametro } from '@/lib/parametros'
import type { Indicadores } from '@/lib/indicadores'

export interface FilaLog {
  id: string
  codigo: string
  valor_anterior: number | string | null
  valor_nuevo: number | string
  vigente_desde: string | null
  nota: string | null
  cambiado_at: string
}

interface FilaIndicador {
  codigo: string
  fecha: string
  valor: number | string
  manual: boolean
  fuente: string | null
}

const CLASE_INPUT = `w-full border border-border rounded-control px-3 py-2 bg-surface text-ink text-sm
  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]`
const CLASE_BOTON = `inline-flex items-center gap-2 rounded-control bg-brand px-3 py-2 text-sm font-medium text-white
  hover:opacity-90 disabled:opacity-50 transition
  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]`
const CLASE_BOTON_2 = `inline-flex items-center gap-2 rounded-control border border-border bg-surface px-3 py-2 text-sm font-medium text-ink
  hover:bg-background disabled:opacity-50 transition
  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]`

function fmtFecha(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}-${m}-${y}`
}

function fmtNum(n: number | string, decimales = 2): string {
  return new Intl.NumberFormat('es-CL', { maximumFractionDigits: decimales }).format(Number(n))
}

export default function ParametrosPanel({
  filas,
  log,
  indicadores,
  errorIndicadores,
  historialIndicadores,
}: {
  filas: FilaParametro[]
  log: FilaLog[]
  indicadores: Indicadores
  errorIndicadores: string | null
  historialIndicadores: FilaIndicador[]
}) {
  const router = useRouter()
  const [editando, setEditando] = useState<string | null>(null)
  const [valor, setValor] = useState('')
  const [vigencia, setVigencia] = useState('')
  const [motivo, setMotivo] = useState('')
  const [cargando, setCargando] = useState<string | null>(null)
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const [manual, setManual] = useState<{ codigo: 'uf' | 'utm' | 'dolar' | 'euro'; fecha: string; valor: string } | null>(null)

  async function llamar(ruta: string, body: Record<string, unknown>) {
    const res = await fetch(ruta, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      if (data?.requiere2fa) {
        router.push('/dashboard/perfil/verificar-2fa?next=/dashboard/admin/parametros')
        throw new Error('Verificación en dos pasos requerida')
      }
      throw new Error(data?.error || 'Ocurrió un error')
    }
    return data
  }

  function abrir(codigo: string, actual: number | null) {
    setAviso(null)
    setEditando(codigo)
    setValor(actual != null ? String(actual) : '')
    setVigencia('')
    setMotivo('')
  }

  async function guardar(codigo: string, etiqueta: string, anterior: number | null, unidad: string) {
    const nuevo = Number(valor.replace(',', '.'))
    if (!Number.isFinite(nuevo)) {
      setAviso({ tipo: 'error', texto: 'El valor debe ser un número' })
      return
    }
    const ok = window.confirm(
      `Vas a cambiar «${etiqueta}» de ${anterior ?? 'sin valor'} a ${nuevo} ${unidad}.\n\n` +
        'Aplicará a documentos y cálculos nuevos para TODOS los usuarios, desde ahora. ' +
        'Los documentos ya guardados no se recalculan.\n\n¿Confirmas el cambio?'
    )
    if (!ok) return
    setCargando(codigo)
    setAviso(null)
    try {
      await llamar('/api/admin/parametros', { codigo, valor: nuevo, vigente_desde: vigencia || null, nota: motivo })
      setEditando(null)
      setAviso({ tipo: 'ok', texto: `«${etiqueta}» actualizado a ${nuevo} ${unidad}` })
      router.refresh()
    } catch (e) {
      setAviso({ tipo: 'error', texto: e instanceof Error ? e.message : 'No se pudo guardar' })
    } finally {
      setCargando(null)
    }
  }

  async function refrescar() {
    setCargando('refrescar')
    setAviso(null)
    try {
      await llamar('/api/admin/indicadores', { accion: 'refrescar' })
      setAviso({ tipo: 'ok', texto: 'Indicadores actualizados' })
      router.refresh()
    } catch (e) {
      setAviso({ tipo: 'error', texto: e instanceof Error ? e.message : 'No se pudo actualizar' })
    } finally {
      setCargando(null)
    }
  }

  async function guardarManual() {
    if (!manual) return
    setCargando('manual')
    setAviso(null)
    try {
      await llamar('/api/admin/indicadores', {
        accion: 'manual',
        codigo: manual.codigo,
        fecha: manual.fecha,
        valor: Number(manual.valor.replace(/\./g, '').replace(',', '.')),
      })
      setManual(null)
      setAviso({ tipo: 'ok', texto: 'Valor guardado a mano. La actualización automática no lo pisará.' })
      router.refresh()
    } catch (e) {
      setAviso({ tipo: 'error', texto: e instanceof Error ? e.message : 'No se pudo guardar' })
    } finally {
      setCargando(null)
    }
  }

  const etiquetaDe = (codigo: string) => DEFINICIONES.find((d) => d.codigo === codigo)?.etiqueta ?? codigo

  return (
    <div className="space-y-8">
      {aviso && (
        <div
          role="status"
          className={`rounded-card border p-3 text-sm ${
            aviso.tipo === 'ok'
              ? 'bg-brand/[0.06] border-brand/25 text-brand'
              : 'bg-danger/[0.06] border-danger/25 text-danger'
          }`}
        >
          {aviso.texto}
        </div>
      )}

      <section>
        <h2 className="text-lg font-semibold text-ink mb-3">Parámetros</h2>
        <div className="bg-surface rounded-card border border-border divide-y divide-border">
          {DEFINICIONES.map((def) => {
            const fila = filas.find((f) => f.codigo === def.codigo)
            const actual = fila ? Number(fila.valor) : null
            const enUso = actual ?? def.respaldo
            return (
              <div key={def.codigo} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-ink">{def.etiqueta}</p>
                    <p className="text-sm text-muted">{def.ayuda}</p>
                    <p className="text-sm text-muted mt-1">
                      {fila ? (
                        <>
                          Actualizado el {fmtFecha(fila.updated_at)}
                          {fila.vigente_desde && <> · vigente desde {fmtFecha(fila.vigente_desde)}</>}
                          {fila.nota && <> · {fila.nota}</>}
                        </>
                      ) : (
                        'Sin valor guardado: la app usa el valor de respaldo del código.'
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <p className="text-xl font-semibold text-ink tabular-nums">
                      {fmtNum(enUso)} <span className="text-sm font-normal text-muted">{def.unidad}</span>
                    </p>
                    {editando !== def.codigo && (
                      <button type="button" onClick={() => abrir(def.codigo, enUso)} className={CLASE_BOTON_2}>
                        Cambiar
                      </button>
                    )}
                  </div>
                </div>

                {editando === def.codigo && (
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    <label className="text-sm">
                      <span className="block text-muted mb-1">Nuevo valor ({def.unidad})</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        step={def.paso}
                        min={def.min}
                        max={def.max}
                        value={valor}
                        onChange={(e) => setValor(e.target.value)}
                        className={CLASE_INPUT}
                      />
                    </label>
                    <label className="text-sm">
                      <span className="block text-muted mb-1">Vigente desde (informativo)</span>
                      <input type="date" value={vigencia} onChange={(e) => setVigencia(e.target.value)} className={CLASE_INPUT} />
                    </label>
                    <label className="text-sm">
                      <span className="block text-muted mb-1">Motivo del cambio (obligatorio)</span>
                      <input
                        type="text"
                        maxLength={300}
                        value={motivo}
                        onChange={(e) => setMotivo(e.target.value)}
                        placeholder="Ej.: cambio de ley, circular SII…"
                        className={CLASE_INPUT}
                      />
                    </label>
                    <div className="sm:col-span-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={cargando === def.codigo || valor === '' || motivo.trim().length < 3}
                        onClick={() => guardar(def.codigo, def.etiqueta, actual, def.unidad)}
                        className={CLASE_BOTON}
                      >
                        {cargando === def.codigo && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
                        Guardar cambio
                      </button>
                      <button type="button" onClick={() => setEditando(null)} className={CLASE_BOTON_2}>
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h2 className="text-lg font-semibold text-ink">UF, UTM, dólar y euro</h2>
          <button type="button" onClick={refrescar} disabled={cargando === 'refrescar'} className={CLASE_BOTON_2}>
            {cargando === 'refrescar' ? (
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Actualizar ahora
          </button>
        </div>
        <p className="text-sm text-muted mb-3">
          Se actualizan solos cuando alguien abre una pantalla que los usa y el valor de hoy no está guardado. Fuente
          principal: findic.cl (declara que los datos vienen del Banco Central); si falla, mindicador.cl. Dólar y euro
          son solo informativos. Si ninguna responde, la app muestra el último valor guardado con su fecha. Verifica
          siempre contra el SII o el Banco Central antes de usarlos en un documento oficial.
        </p>
        {errorIndicadores && (
          <div className="mb-3 rounded-card border border-danger/25 bg-danger/[0.06] p-3 text-sm text-danger">
            No se pudo actualizar: {errorIndicadores}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {([
            ['uf', 'UF', indicadores.uf],
            ['utm', 'UTM', indicadores.utm],
            ['dolar', 'Dólar', indicadores.dolar],
            ['euro', 'Euro', indicadores.euro],
          ] as const).map(([codigo, nombre, v]) => (
            <div key={codigo} className="bg-surface rounded-card border border-border p-4">
              <p className="text-sm text-muted">{nombre}</p>
              <p className="text-xl font-semibold text-ink tabular-nums">
                {v ? `$${fmtNum(v.valor)}` : 'Sin dato'}
              </p>
              <p className="text-sm text-muted">
                {v ? `Al ${fmtFecha(v.fecha)}${v.manual ? ' · ingresado a mano' : v.fuente ? ` · ${v.fuente}` : ''}` : 'Aún no hay valores guardados'}
              </p>
              <button
                type="button"
                onClick={() =>
                  setManual({ codigo, fecha: new Date().toISOString().slice(0, 10), valor: '' })
                }
                className={`${CLASE_BOTON_2} mt-3`}
              >
                Ingresar a mano
              </button>
            </div>
          ))}
        </div>

        {manual && (
          <div className="mt-3 bg-surface rounded-card border border-border p-4 grid gap-3 sm:grid-cols-3">
            <p className="sm:col-span-3 text-sm text-muted">
              Valor manual de {manual.codigo.toUpperCase()}: queda marcado como «ingresado a mano» y la actualización
              automática no lo reemplaza para esa fecha.
            </p>
            <label className="text-sm">
              <span className="block text-muted mb-1">Fecha</span>
              <input
                type="date"
                value={manual.fecha}
                onChange={(e) => setManual({ ...manual, fecha: e.target.value })}
                className={CLASE_INPUT}
              />
            </label>
            <label className="text-sm">
              <span className="block text-muted mb-1">Valor en pesos</span>
              <input
                type="text"
                inputMode="decimal"
                value={manual.valor}
                onChange={(e) => setManual({ ...manual, valor: e.target.value })}
                placeholder="Ej.: 39500,25"
                className={CLASE_INPUT}
              />
            </label>
            <div className="flex items-end gap-2">
              <button
                type="button"
                disabled={cargando === 'manual' || manual.valor.trim() === ''}
                onClick={guardarManual}
                className={CLASE_BOTON}
              >
                {cargando === 'manual' && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
                Guardar
              </button>
              <button type="button" onClick={() => setManual(null)} className={CLASE_BOTON_2}>
                Cancelar
              </button>
            </div>
          </div>
        )}

        {historialIndicadores.length > 0 && (
          <div className="mt-3 bg-surface rounded-card border border-border overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Últimos valores guardados de los indicadores</caption>
              <thead>
                <tr className="text-left text-muted border-b border-border">
                  <th scope="col" className="px-4 py-2 font-medium">Indicador</th>
                  <th scope="col" className="px-4 py-2 font-medium">Fecha</th>
                  <th scope="col" className="px-4 py-2 font-medium text-right">Valor</th>
                  <th scope="col" className="px-4 py-2 font-medium">Origen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {historialIndicadores.map((h) => (
                  <tr key={`${h.codigo}-${h.fecha}`}>
                    <td className="px-4 py-2 text-ink">{h.codigo.toUpperCase()}</td>
                    <td className="px-4 py-2 text-ink">{fmtFecha(h.fecha)}</td>
                    <td className="px-4 py-2 text-ink text-right tabular-nums">${fmtNum(h.valor)}</td>
                    <td className="px-4 py-2 text-muted">{h.manual ? 'Manual' : (h.fuente ?? '—')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold text-ink mb-3">Historial de cambios</h2>
        {log.length === 0 ? (
          <p className="text-sm text-muted">Aún no hay cambios registrados.</p>
        ) : (
          <div className="bg-surface rounded-card border border-border divide-y divide-border">
            {log.map((l) => (
              <div key={l.id} className="p-3 text-sm">
                <p className="text-ink">
                  <span className="font-medium">{etiquetaDe(l.codigo)}</span>:{' '}
                  {l.valor_anterior != null ? fmtNum(l.valor_anterior) : 'sin valor'} → {fmtNum(l.valor_nuevo)}
                </p>
                <p className="text-muted">
                  {fmtFecha(l.cambiado_at)}
                  {l.vigente_desde && <> · vigente desde {fmtFecha(l.vigente_desde)}</>}
                  {l.nota && <> · {l.nota}</>}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
