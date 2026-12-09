'use client'

import { Fragment, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Info, Loader2, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { registrarPagoDocumento } from '@/lib/contabilizar'
import { TIPOS_DOC } from '@/lib/iva'
import { formatCLP, mensajeErrorGuardado } from '@/lib/utils'
import ExportButtons from '@/components/ExportButtons'
import type { DocumentoCV, PagoCV } from '@/types'

type Medio = PagoCV['medio']

const MEDIOS: { value: Medio; label: string }[] = [
  { value: 'transferencia', label: 'Transferencia' },
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'tarjeta', label: 'Tarjeta' },
]

const INPUT =
  'rounded-control border border-border bg-surface text-ink px-2 py-1.5 text-sm ' +
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]'

function hoyEnAnio(anio: number): string {
  const hoy = new Date()
  if (hoy.getFullYear() === anio) {
    return `${anio}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`
  }
  return `${anio}-12-31`
}

function antiguedad(fecha: string): { dias: number; etiqueta: string; clase: string } {
  const dias = Math.floor((Date.now() - new Date(fecha + 'T00:00:00').getTime()) / 86400000)
  if (dias <= 30) return { dias, etiqueta: '0 a 30 días', clase: 'text-muted' }
  if (dias <= 60) return { dias, etiqueta: '31 a 60 días', clase: 'text-warning' }
  if (dias <= 90) return { dias, etiqueta: '61 a 90 días', clase: 'text-warning' }
  return { dias, etiqueta: 'Más de 90 días', clase: 'text-danger' }
}

export default function CobrarPagar({
  documentos,
  pagos,
  anio,
}: {
  documentos: DocumentoCV[]
  pagos: PagoCV[]
  anio: number
}) {
  const router = useRouter()
  const supabase = createClient()
  const [abierto, setAbierto] = useState<string | null>(null)
  const [fecha, setFecha] = useState(hoyEnAnio(anio))
  const [monto, setMonto] = useState('')
  const [medio, setMedio] = useState<Medio>('transferencia')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const filas = useMemo(
    () =>
      documentos.map((d) => {
        const mios = pagos.filter((p) => p.documento_id === d.id)
        const pagado = mios.reduce((acc, p) => acc + p.monto, 0)
        return { doc: d, pagos: mios, pagado, saldo: d.total - pagado }
      }),
    [documentos, pagos]
  )

  const porCobrar = filas.filter((f) => f.doc.tipo === 'venta' && f.saldo > 0)
  const porPagar = filas.filter((f) => f.doc.tipo === 'compra' && f.saldo > 0)
  const conPagos = filas.filter((f) => f.pagos.length > 0)
  const total = (l: typeof filas) => l.reduce((acc, f) => acc + f.saldo, 0)

  function abrir(f: (typeof filas)[number]) {
    setAbierto(f.doc.id)
    setMonto(String(f.saldo))
    setFecha(hoyEnAnio(anio))
    setMedio('transferencia')
    setError(null)
  }

  async function guardar(e: React.FormEvent, f: (typeof filas)[number]) {
    e.preventDefault()
    setError(null)
    const m = Math.round(Number(monto) || 0)
    if (m <= 0) return setError('Ingresa el monto pagado.')
    if (m > f.saldo) return setError(`El pago no puede superar el saldo pendiente (${formatCLP(f.saldo)}).`)
    if (!fecha || Number(fecha.split('-')[0]) !== anio) return setError(`La fecha debe estar dentro del año ${anio}.`)
    setGuardando(true)
    try {
      await registrarPagoDocumento(supabase, f.doc, { fecha, monto: m, medio })
      setAbierto(null)
      router.refresh()
    } catch (err) {
      setError(mensajeErrorGuardado(err as { code?: string }, 'No se pudo registrar el pago. Inténtalo de nuevo.'))
    } finally {
      setGuardando(false)
    }
  }

  async function borrarPago(p: PagoCV) {
    if (
      !confirm(
        `¿Eliminar el pago de ${formatCLP(p.monto)} del ${new Date(p.fecha + 'T00:00:00').toLocaleDateString('es-CL')}?\n\n` +
          'Se borra también su asiento en Caja o Banco, y la factura vuelve a tener ese monto pendiente. Esta acción no se puede deshacer.'
      )
    )
      return
    const { error: err } = await supabase.from('pagos_cv').delete().eq('id', p.id)
    if (err) return setError(mensajeErrorGuardado(err, 'No se pudo eliminar el pago.'))
    router.refresh()
  }

  function Tabla({ titulo, vacio, lista, verbo }: { titulo: string; vacio: string; lista: typeof filas; verbo: string }) {
    return (
      <section className="rounded-card border border-border bg-surface overflow-hidden">
        <div className="flex items-baseline justify-between gap-3 border-b border-border px-5 py-4">
          <h2 className="font-semibold text-ink text-sm">{titulo}</h2>
          <span className="text-sm font-semibold text-ink tabular-nums">{formatCLP(total(lista))}</span>
        </div>
        {lista.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">{vacio}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted">
                  <th className="px-4 py-2 font-medium">Fecha</th>
                  <th className="px-4 py-2 font-medium">Documento</th>
                  <th className="px-4 py-2 font-medium">Contraparte</th>
                  <th className="px-4 py-2 font-medium text-right">Total</th>
                  <th className="px-4 py-2 font-medium text-right">Pagado</th>
                  <th className="px-4 py-2 font-medium text-right">Saldo</th>
                  <th className="px-4 py-2 font-medium">Antigüedad</th>
                  <th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {lista.map((f) => {
                  const a = antiguedad(f.doc.fecha)
                  return (
                    <Fragment key={f.doc.id}>
                      <tr className="border-b border-border last:border-0">
                        <td className="px-4 py-3 text-muted whitespace-nowrap tabular-nums">
                          {new Date(f.doc.fecha + 'T00:00:00').toLocaleDateString('es-CL')}
                        </td>
                        <td className="px-4 py-3 text-ink">
                          {TIPOS_DOC.find((t) => t.value === f.doc.tipo_doc)?.label ?? 'Documento'} {f.doc.folio ?? ''}
                        </td>
                        <td className="px-4 py-3 text-ink">{f.doc.razon_social_contraparte ?? f.doc.rut_contraparte ?? '—'}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{formatCLP(f.doc.total)}</td>
                        <td className="px-4 py-3 text-right text-muted tabular-nums">{f.pagado > 0 ? formatCLP(f.pagado) : '—'}</td>
                        <td className="px-4 py-3 text-right font-medium text-ink tabular-nums">{formatCLP(f.saldo)}</td>
                        <td className={`px-4 py-3 whitespace-nowrap ${a.clase}`}>{a.etiqueta}</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => (abierto === f.doc.id ? setAbierto(null) : abrir(f))}
                            className="rounded-control border border-border px-3 py-1 text-xs font-medium text-ink hover:bg-background transition-colors
                              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                          >
                            {abierto === f.doc.id ? 'Cancelar' : verbo}
                          </button>
                        </td>
                      </tr>
                      {abierto === f.doc.id && (
                        <tr className="border-b border-border bg-background">
                          <td colSpan={8} className="px-4 py-3">
                            <form onSubmit={(e) => guardar(e, f)} className="flex flex-wrap items-end gap-3">
                              <div>
                                <label className="mb-1 block text-xs font-medium text-muted">Fecha del pago</label>
                                <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={INPUT} />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-medium text-muted">Monto</label>
                                <input
                                  inputMode="numeric"
                                  value={monto}
                                  onChange={(e) => setMonto(e.target.value)}
                                  className={`${INPUT} w-32 tabular-nums`}
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-medium text-muted">Medio</label>
                                <select value={medio} onChange={(e) => setMedio(e.target.value as Medio)} className={INPUT}>
                                  {MEDIOS.map((m) => (
                                    <option key={m.value} value={m.value}>{m.label}</option>
                                  ))}
                                </select>
                              </div>
                              <button
                                type="submit"
                                disabled={guardando}
                                className="inline-flex items-center gap-2 rounded-control bg-brand px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60 transition-colors
                                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                              >
                                {guardando && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
                                Guardar pago
                              </button>
                              {error && <p className="w-full text-sm text-danger">{error}</p>}
                            </form>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    )
  }

  const exportData = [
    ['Tipo', 'Fecha', 'Folio', 'Contraparte', 'Total', 'Pagado', 'Saldo', 'Antigüedad'],
    ...[...porCobrar.map((f) => ['Por cobrar', f]), ...porPagar.map((f) => ['Por pagar', f])].map(([t, f]) => {
      const x = f as (typeof filas)[number]
      return [
        t as string,
        x.doc.fecha,
        x.doc.folio ?? '',
        x.doc.razon_social_contraparte ?? '',
        x.doc.total,
        x.pagado,
        x.saldo,
        antiguedad(x.doc.fecha).etiqueta,
      ]
    }),
  ]

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2 rounded-card border border-border bg-background p-4 text-sm text-muted">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Aquí aparecen los documentos que registraste con forma de pago <strong>Crédito</strong>. Al registrar un
          pago se genera su asiento (compra: Proveedores contra Caja o Banco; venta: Caja o Banco contra Clientes),
          que aparece en Caja, Diario, Mayor y Balance. Las notas de crédito no se descuentan solas: si una factura
          tiene nota de crédito, registra su monto como pago.
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-card border border-border bg-surface p-5">
          <p className="text-xs font-medium text-muted mb-1">Total por cobrar (clientes)</p>
          <p className="text-xl font-semibold text-ink tabular-nums">{formatCLP(total(porCobrar))}</p>
        </div>
        <div className="rounded-card border border-border bg-surface p-5">
          <p className="text-xs font-medium text-muted mb-1">Total por pagar (proveedores)</p>
          <p className="text-xl font-semibold text-ink tabular-nums">{formatCLP(total(porPagar))}</p>
        </div>
      </div>

      {(porCobrar.length > 0 || porPagar.length > 0) && (
        <div className="flex justify-end">
          <ExportButtons filename={`cobrar-pagar-${anio}`} sheetName="Por cobrar y pagar" data={exportData} />
        </div>
      )}

      {Tabla({ titulo: 'Por cobrar', vacio: 'No hay ventas a crédito pendientes de cobro.', lista: porCobrar, verbo: 'Registrar cobro' })}
      {Tabla({ titulo: 'Por pagar', vacio: 'No hay compras a crédito pendientes de pago.', lista: porPagar, verbo: 'Registrar pago' })}

      {conPagos.length > 0 && (
        <details className="group rounded-card border border-border bg-surface">
          <summary className="cursor-pointer list-none px-5 py-4 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
            Pagos registrados ({conPagos.reduce((acc, f) => acc + f.pagos.length, 0)})
          </summary>
          <ul className="divide-y divide-border border-t border-border">
            {conPagos.flatMap((f) =>
              f.pagos.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                  <span className="text-ink">
                    {new Date(p.fecha + 'T00:00:00').toLocaleDateString('es-CL')} · {f.doc.razon_social_contraparte ?? 'Documento'}{' '}
                    {f.doc.folio ?? ''}
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="tabular-nums text-ink">{formatCLP(p.monto)}</span>
                    <button
                      onClick={() => borrarPago(p)}
                      title="Eliminar pago"
                      className="text-muted hover:text-danger transition-colors
                        focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </span>
                </li>
              ))
            )}
          </ul>
        </details>
      )}
    </div>
  )
}
