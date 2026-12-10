import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, ScrollText } from 'lucide-react'
import { formatCLP } from '@/lib/utils'
import ExportButtons from '@/components/ExportButtons'
import type { Empresa, Periodo, Movimiento, PlanCuenta } from '@/types'

type MovimientoConCuenta = Movimiento & { plan_cuentas: Pick<PlanCuenta, 'nombre' | 'codigo'> | null }

export default async function LibroDiarioPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ periodo?: string }>
}) {
  const { id } = await params
  const { periodo } = await searchParams
  const supabase = await createClient()

  const { data: empresa } = await supabase
    .from('empresas')
    .select('*')
    .eq('id', id)
    .single()

  if (!empresa) notFound()

  const anioActual = new Date().getFullYear()
  const anioBuscado = periodo ? Number(periodo) : anioActual

  const { data: periodos } = await supabase
    .from('periodos')
    .select('*')
    .eq('empresa_id', id)
    .order('anio', { ascending: false })

  const periodoActivo =
    (periodos as Periodo[] | null)?.find((p) => p.anio === anioBuscado) ??
    (periodos as Periodo[] | null)?.[0]

  if (!periodoActivo) notFound()

  const { data: movimientos } = await supabase
    .from('movimientos')
    .select('*, plan_cuentas(nombre, codigo)')
    .eq('periodo_id', periodoActivo.id)
    .order('fecha', { ascending: true })
    .order('created_at', { ascending: true })

  const emp = empresa as Empresa
  // Orden estable: fecha, comprobante (para que las líneas de un mismo asiento queden juntas),
  // luego Debe antes que Haber. Así el libro se ve igual siempre, también tras restaurar un respaldo
  // (las filas cargadas juntas comparten created_at y no sirven para desempatar).
  const todosMovimientos = [...((movimientos as MovimientoConCuenta[] | null) ?? [])].sort(
    (a, b) =>
      a.fecha.localeCompare(b.fecha) ||
      (a.n_comprobante ?? '').localeCompare(b.n_comprobante ?? '', 'es', { numeric: true }) ||
      (a.asiento_id ?? '').localeCompare(b.asiento_id ?? '') ||
      a.created_at.localeCompare(b.created_at) ||
      (b.debe || 0) - (a.debe || 0) ||
      (a.plan_cuentas?.codigo ?? '').localeCompare(b.plan_cuentas?.codigo ?? '', 'es', { numeric: true })
  )

  // Agrupar por "asiento": misma fecha + mismo n_comprobante (o cada movimiento suelto
  // si no tiene comprobante) para mostrar los pares debe/haber juntos, como un libro diario real
  type Asiento = { fecha: string; nComprobante: string | null; movimientos: MovimientoConCuenta[] }
  const asientos: Asiento[] = []
  for (const m of todosMovimientos) {
    const ultimo = asientos[asientos.length - 1]
    if (
      ultimo &&
      ultimo.fecha === m.fecha &&
      ultimo.nComprobante !== null &&
      ultimo.nComprobante === m.n_comprobante
    ) {
      ultimo.movimientos.push(m)
    } else {
      asientos.push({ fecha: m.fecha, nComprobante: m.n_comprobante, movimientos: [m] })
    }
  }

  const totalDebe = todosMovimientos.reduce((acc, m) => acc + (m.debe || 0), 0)
  const totalHaber = todosMovimientos.reduce((acc, m) => acc + (m.haber || 0), 0)
  // Cuadratura: solo compara los totales ya calculados arriba, no altera cómo se
  // generan o registran los asientos.
  const diferenciaCuadratura = totalDebe - totalHaber
  const asientosCuadrados = diferenciaCuadratura === 0

  return (
    <div>
      <Link
        href={`/dashboard/empresa/${id}`}
        className="inline-flex items-center gap-2 rounded-control border border-brand bg-brand px-4 py-2
          text-sm font-semibold text-white shadow-sm hover:bg-brand-hover hover:shadow transition mb-6
          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver a {emp.razon_social}
      </Link>

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-display font-semibold text-ink">Libro Diario</h1>
          <p className="text-muted text-sm mt-1">
            Período {periodoActivo.anio} · orden cronológico
          </p>
        </div>

        <div className="flex items-center gap-3">
          {periodos && periodos.length > 1 && (
            <div className="flex gap-2">
              {(periodos as Periodo[]).map((p) => (
                <Link
                  key={p.id}
                  href={`/dashboard/empresa/${id}/diario?periodo=${p.anio}`}
                  className={`px-3 py-1.5 rounded-control text-sm font-medium transition-colors
                    focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)] ${
                    p.id === periodoActivo.id
                      ? 'bg-brand text-white'
                      : 'bg-surface border border-border text-muted hover:bg-background'
                  }`}
                >
                  {p.anio}
                </Link>
              ))}
            </div>
          )}
          {todosMovimientos.length > 0 && (
            <ExportButtons
              filename={`libro-diario-${emp.razon_social}-${periodoActivo.anio}`}
              sheetName="Libro Diario"
              data={[
                ['Fecha', 'N° Comp.', 'Cuenta', 'Detalle', 'Debe', 'Haber'],
                ...todosMovimientos.map((m) => [
                  new Date(m.fecha + 'T00:00:00').toLocaleDateString('es-CL'),
                  m.n_comprobante || '',
                  m.plan_cuentas ? `${m.plan_cuentas.codigo} · ${m.plan_cuentas.nombre}` : '',
                  m.detalle,
                  m.debe || 0,
                  m.haber || 0,
                ]),
                ['', '', '', 'Totales', totalDebe, totalHaber],
              ]}
            />
          )}
        </div>
      </div>

      {todosMovimientos.length === 0 ? (
        <div className="bg-surface rounded-card border border-border text-center py-16">
          <ScrollText className="w-10 h-10 text-muted mx-auto mb-3" />
          <p className="text-muted text-sm">Aún no hay movimientos registrados en este período</p>
          <Link
            href={`/dashboard/empresa/${id}/caja`}
            className="inline-block mt-4 text-sm text-brand hover:text-brand-hover font-medium
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          >
            Ir a Caja Americano a registrar movimientos
          </Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <div className="bg-surface rounded-card border border-border p-5">
              <p className="text-xs text-muted">Total Debe</p>
              <p className="text-lg font-semibold text-success mt-1 tabular-nums">{formatCLP(totalDebe)}</p>
            </div>
            <div className="bg-surface rounded-card border border-border p-5">
              <p className="text-xs text-muted">Total Haber</p>
              <p className="text-lg font-semibold text-danger mt-1 tabular-nums">{formatCLP(totalHaber)}</p>
            </div>
            <div className="bg-surface rounded-card border border-border p-5">
              <p className="text-xs text-muted">Cuadratura</p>
              <p
                className={`text-lg font-semibold mt-1 tabular-nums ${
                  asientosCuadrados ? 'text-success' : 'text-danger'
                }`}
              >
                {asientosCuadrados ? 'Cuadrado' : `Diferencia ${formatCLP(Math.abs(diferenciaCuadratura))}`}
              </p>
            </div>
          </div>

          <div className="bg-surface rounded-card border border-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[720px]">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted">
                    <th className="px-4 py-3 font-medium">Fecha</th>
                    <th className="px-4 py-3 font-medium">N° Comp.</th>
                    <th className="px-4 py-3 font-medium">Cuenta</th>
                    <th className="px-4 py-3 font-medium">Detalle</th>
                    <th className="px-4 py-3 font-medium text-right border-l border-border">Debe</th>
                    <th className="px-4 py-3 font-medium text-right">Haber</th>
                  </tr>
                </thead>
                <tbody>
                  {asientos.flatMap((asiento, i) =>
                    asiento.movimientos.map((m, j) => (
                      <tr
                        key={m.id}
                        className={`border-b border-border last:border-0 hover:bg-background transition-colors ${
                          j === 0 ? 'border-t border-t-border' : ''
                        } ${i % 2 === 1 ? 'bg-background/60' : ''}`}
                      >
                        <td className="px-4 py-3 text-muted whitespace-nowrap tabular-nums">
                          {j === 0 ? new Date(m.fecha + 'T00:00:00').toLocaleDateString('es-CL') : ''}
                        </td>
                        <td className="px-4 py-3 text-ink font-medium tabular-nums">
                          {j === 0 ? (m.n_comprobante || '—') : ''}
                        </td>
                        <td className="px-4 py-3 text-ink">
                          {m.plan_cuentas ? `${m.plan_cuentas.codigo} · ${m.plan_cuentas.nombre}` : '—'}
                        </td>
                        <td className="px-4 py-3 text-muted">{m.detalle}</td>
                        <td className="px-4 py-3 text-right text-success font-medium tabular-nums border-l border-border">
                          {m.debe > 0 ? formatCLP(m.debe) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right text-danger font-medium tabular-nums">
                          {m.haber > 0 ? formatCLP(m.haber) : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-border font-semibold">
                    <td className="px-4 py-3 text-ink" colSpan={4}>
                      Totales
                    </td>
                    <td className="px-4 py-3 text-right text-success tabular-nums border-l border-border">{formatCLP(totalDebe)}</td>
                    <td className="px-4 py-3 text-right text-danger tabular-nums">{formatCLP(totalHaber)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
