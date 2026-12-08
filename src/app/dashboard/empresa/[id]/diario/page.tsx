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
  const todosMovimientos = (movimientos as MovimientoConCuenta[] | null) ?? []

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

  return (
    <div>
      <Link
        href={`/dashboard/empresa/${id}`}
        className="inline-flex items-center gap-1.5 text-sm text-gray-500
          hover:text-gray-900 transition-colors mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        {emp.razon_social}
      </Link>

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Libro Diario</h1>
          <p className="text-gray-500 text-sm mt-1">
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
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                    p.id === periodoActivo.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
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
        <div className="bg-white rounded-2xl border border-gray-200 text-center py-16">
          <ScrollText className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 text-sm">Aún no hay movimientos registrados en este período</p>
          <Link
            href={`/dashboard/empresa/${id}/caja`}
            className="inline-block mt-4 text-sm text-blue-600 hover:text-blue-700 font-medium"
          >
            Ir a Caja Americano a registrar movimientos
          </Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div className="bg-white rounded-2xl border border-gray-200 p-5">
              <p className="text-xs text-gray-500">Total Debe</p>
              <p className="text-lg font-bold text-green-600 mt-1">{formatCLP(totalDebe)}</p>
            </div>
            <div className="bg-white rounded-2xl border border-gray-200 p-5">
              <p className="text-xs text-gray-500">Total Haber</p>
              <p className="text-lg font-bold text-red-600 mt-1">{formatCLP(totalHaber)}</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
                    <th className="px-4 py-3 font-medium">Fecha</th>
                    <th className="px-4 py-3 font-medium">N° Comp.</th>
                    <th className="px-4 py-3 font-medium">Cuenta</th>
                    <th className="px-4 py-3 font-medium">Detalle</th>
                    <th className="px-4 py-3 font-medium text-right">Debe</th>
                    <th className="px-4 py-3 font-medium text-right">Haber</th>
                  </tr>
                </thead>
                <tbody>
                  {asientos.flatMap((asiento, i) =>
                    asiento.movimientos.map((m, j) => (
                      <tr
                        key={m.id}
                        className={`border-b border-gray-100 last:border-0 hover:bg-gray-50 ${
                          i % 2 === 1 ? 'bg-gray-50/40' : ''
                        }`}
                      >
                        <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                          {j === 0 ? new Date(m.fecha + 'T00:00:00').toLocaleDateString('es-CL') : ''}
                        </td>
                        <td className="px-4 py-3 text-gray-500">
                          {j === 0 ? (m.n_comprobante || '—') : ''}
                        </td>
                        <td className="px-4 py-3 text-gray-900">
                          {m.plan_cuentas ? `${m.plan_cuentas.codigo} · ${m.plan_cuentas.nombre}` : '—'}
                        </td>
                        <td className="px-4 py-3 text-gray-600">{m.detalle}</td>
                        <td className="px-4 py-3 text-right text-green-600 font-medium">
                          {m.debe > 0 ? formatCLP(m.debe) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right text-red-600 font-medium">
                          {m.haber > 0 ? formatCLP(m.haber) : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-gray-200 font-semibold">
                    <td className="px-4 py-3 text-gray-900" colSpan={4}>
                      Totales
                    </td>
                    <td className="px-4 py-3 text-right text-green-700">{formatCLP(totalDebe)}</td>
                    <td className="px-4 py-3 text-right text-red-700">{formatCLP(totalHaber)}</td>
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
