import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Table2 } from 'lucide-react'
import { formatCLP, MESES } from '@/lib/utils'
import ExportButtons from '@/components/ExportButtons'
import type { Empresa, Periodo, PlanCuenta, Movimiento } from '@/types'

export default async function ResumenMensualPage({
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

  const [{ data: cuentas }, { data: movimientos }] = await Promise.all([
    supabase
      .from('plan_cuentas')
      .select('*')
      .eq('empresa_id', id)
      .eq('activa', true)
      .order('codigo'),
    supabase
      .from('movimientos')
      .select('*')
      .eq('periodo_id', periodoActivo.id),
  ])

  const emp = empresa as Empresa
  const todasCuentas = (cuentas as PlanCuenta[]) ?? []
  const todosMovimientos = (movimientos as Movimiento[]) ?? []

  // Para cada cuenta: neto (debe - haber) por mes (1-12) + total anual
  const filas = todasCuentas
    .map((c) => {
      const movs = todosMovimientos.filter((m) => m.cuenta_id === c.id)
      const porMes = Array.from({ length: 12 }, (_, i) => {
        const mes = i + 1
        const delMes = movs.filter((m) => m.mes === mes)
        const debe = delMes.reduce((acc, m) => acc + (m.debe || 0), 0)
        const haber = delMes.reduce((acc, m) => acc + (m.haber || 0), 0)
        return debe - haber
      })
      const total = porMes.reduce((acc, v) => acc + v, 0)
      return { cuenta: c, porMes, total, tieneMovimientos: movs.length > 0 }
    })
    .filter((f) => f.tieneMovimientos)

  const totalesPorMes = Array.from({ length: 12 }, (_, i) =>
    filas.reduce((acc, f) => acc + f.porMes[i], 0)
  )
  const totalGeneral = totalesPorMes.reduce((acc, v) => acc + v, 0)

  return (
    <div>
      <Link
        href={`/dashboard/empresa/${id}`}
        className="inline-flex items-center gap-2 rounded-control border border-brand bg-brand px-5 py-2.5
          text-base font-semibold text-white shadow-sm hover:bg-brand-hover hover:shadow transition mb-6
          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
      >
        <ArrowLeft className="w-5 h-5" />
        Volver a {emp.razon_social}
      </Link>

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-display font-semibold text-ink">Resumen Mensual</h1>
          <p className="text-muted text-sm mt-1">
            Período {periodoActivo.anio} · neto (debe − haber) por cuenta y mes
          </p>
        </div>

        <div className="flex items-center gap-3">
          {periodos && periodos.length > 1 && (
            <div className="flex gap-2">
              {(periodos as Periodo[]).map((p) => (
                <Link
                  key={p.id}
                  href={`/dashboard/empresa/${id}/resumen?periodo=${p.anio}`}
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
          {filas.length > 0 && (
            <ExportButtons
              filename={`resumen-mensual-${emp.razon_social}-${periodoActivo.anio}`}
              sheetName="Resumen Mensual"
              data={[
                ['Cuenta', ...MESES.map((m) => m.slice(0, 3)), 'Total'],
                ...filas.map((f) => [`${f.cuenta.codigo} · ${f.cuenta.nombre}`, ...f.porMes, f.total]),
                ['Totales', ...totalesPorMes, totalGeneral],
              ]}
            />
          )}
        </div>
      </div>

      {filas.length === 0 ? (
        <div className="bg-surface rounded-card border border-border text-center py-16">
          <Table2 className="w-10 h-10 text-muted mx-auto mb-3" />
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
        <div className="bg-surface rounded-card border border-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[920px]">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted">
                  <th className="px-4 py-3 font-medium sticky left-0 bg-surface">Cuenta</th>
                  {MESES.map((m) => (
                    <th key={m} className="px-3 py-3 font-medium text-right whitespace-nowrap">
                      {m.slice(0, 3)}
                    </th>
                  ))}
                  <th className="px-4 py-3 font-medium text-right whitespace-nowrap">Total</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.cuenta.id} className="border-b border-border last:border-0 hover:bg-background">
                    <td className="px-4 py-3 text-ink font-medium whitespace-nowrap sticky left-0 bg-surface">
                      {f.cuenta.codigo} · {f.cuenta.nombre}
                    </td>
                    {f.porMes.map((v, i) => (
                      <td
                        key={i}
                        className={`px-3 py-3 text-right whitespace-nowrap tabular-nums ${
                          v === 0 ? 'text-muted' : 'text-ink'
                        }`}
                      >
                        {v === 0 ? '—' : formatCLP(v)}
                      </td>
                    ))}
                    <td className="px-4 py-3 text-right font-semibold text-ink whitespace-nowrap tabular-nums">
                      {formatCLP(f.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border font-semibold bg-background">
                  <td className="px-4 py-3 text-ink sticky left-0 bg-background">Totales</td>
                  {totalesPorMes.map((v, i) => (
                    <td key={i} className="px-3 py-3 text-right text-ink whitespace-nowrap tabular-nums">
                      {v === 0 ? '—' : formatCLP(v)}
                    </td>
                  ))}
                  <td className="px-4 py-3 text-right text-ink whitespace-nowrap tabular-nums">
                    {formatCLP(totalGeneral)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
