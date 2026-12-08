import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, BookOpen } from 'lucide-react'
import { formatCLP } from '@/lib/utils'
import ExportButtons from '@/components/ExportButtons'
import type { Empresa, Periodo, PlanCuenta, Movimiento } from '@/types'

export default async function LibroMayorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ periodo?: string; cuenta?: string }>
}) {
  const { id } = await params
  const { periodo, cuenta: cuentaSeleccionada } = await searchParams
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
      .eq('periodo_id', periodoActivo.id)
      .order('fecha', { ascending: true }),
  ])

  const emp = empresa as Empresa
  const todasCuentas = (cuentas as PlanCuenta[]) ?? []
  const todosMovimientos = (movimientos as Movimiento[]) ?? []

  // Agrupar movimientos por cuenta y calcular totales
  const resumenPorCuenta = todasCuentas.map((c) => {
    const movs = todosMovimientos
      .filter((m) => m.cuenta_id === c.id)
      .sort((a, b) => {
        if (a.fecha !== b.fecha) return a.fecha.localeCompare(b.fecha)
        return a.created_at.localeCompare(b.created_at)
      })
    const totalDebe = movs.reduce((acc, m) => acc + (m.debe || 0), 0)
    const totalHaber = movs.reduce((acc, m) => acc + (m.haber || 0), 0)
    let saldo = 0
    const movsConSaldo = movs.map((m) => {
      saldo += (m.debe || 0) - (m.haber || 0)
      return { ...m, saldoAcumulado: saldo }
    })
    return { cuenta: c, movimientos: movsConSaldo, totalDebe, totalHaber, saldo: totalDebe - totalHaber }
  })

  const cuentaActiva = cuentaSeleccionada
    ? resumenPorCuenta.find((r) => r.cuenta.id === cuentaSeleccionada)
    : null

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
          <h1 className="text-xl font-bold text-gray-900">Libro Mayor</h1>
          <p className="text-gray-500 text-sm mt-1">Período {periodoActivo.anio}</p>
        </div>

        <div className="flex items-center gap-3">
          {periodos && periodos.length > 1 && (
            <div className="flex gap-2">
              {(periodos as Periodo[]).map((p) => (
                <Link
                  key={p.id}
                  href={`/dashboard/empresa/${id}/mayor?periodo=${p.anio}`}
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
          {!cuentaActiva && resumenPorCuenta.some((r) => r.movimientos.length > 0) && (
            <ExportButtons
              filename={`libro-mayor-${emp.razon_social}-${periodoActivo.anio}`}
              sheetName="Libro Mayor"
              data={[
                ['Cuenta', 'Movimientos', 'Total Debe', 'Total Haber', 'Saldo'],
                ...resumenPorCuenta
                  .filter((r) => r.movimientos.length > 0)
                  .map((r) => [
                    `${r.cuenta.codigo} · ${r.cuenta.nombre}`,
                    r.movimientos.length,
                    r.totalDebe,
                    r.totalHaber,
                    r.saldo,
                  ]),
              ]}
            />
          )}
          {cuentaActiva && cuentaActiva.movimientos.length > 0 && (
            <ExportButtons
              filename={`mayor-${cuentaActiva.cuenta.nombre}-${periodoActivo.anio}`}
              sheetName={cuentaActiva.cuenta.nombre}
              data={[
                ['Fecha', 'N°', 'Detalle', 'Debe', 'Haber', 'Saldo'],
                ...cuentaActiva.movimientos.map((m) => [
                  new Date(m.fecha + 'T00:00:00').toLocaleDateString('es-CL'),
                  m.n_comprobante || '',
                  m.detalle,
                  m.debe || 0,
                  m.haber || 0,
                  m.saldoAcumulado,
                ]),
              ]}
            />
          )}
        </div>
      </div>

      {!cuentaActiva ? (
        // Vista resumen: todas las cuentas con sus totales
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          {resumenPorCuenta.every((r) => r.movimientos.length === 0) ? (
            <div className="text-center py-16">
              <BookOpen className="w-10 h-10 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500 text-sm">
                Aún no hay movimientos registrados en este período
              </p>
              <Link
                href={`/dashboard/empresa/${id}/caja`}
                className="inline-block mt-4 text-sm text-blue-600 hover:text-blue-700 font-medium"
              >
                Ir a Caja Americano a registrar movimientos
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
                    <th className="px-4 py-3 font-medium">Cuenta</th>
                    <th className="px-4 py-3 font-medium text-right">Movimientos</th>
                    <th className="px-4 py-3 font-medium text-right">Total Debe</th>
                    <th className="px-4 py-3 font-medium text-right">Total Haber</th>
                    <th className="px-4 py-3 font-medium text-right">Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {resumenPorCuenta
                    .filter((r) => r.movimientos.length > 0)
                    .map((r) => (
                      <tr key={r.cuenta.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50">
                        <td className="px-4 py-3">
                          <Link
                            href={`/dashboard/empresa/${id}/mayor?periodo=${periodoActivo.anio}&cuenta=${r.cuenta.id}`}
                            className="text-gray-900 font-medium hover:text-blue-600"
                          >
                            {r.cuenta.codigo} · {r.cuenta.nombre}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-right text-gray-500">{r.movimientos.length}</td>
                        <td className="px-4 py-3 text-right text-green-600 font-medium">
                          {r.totalDebe > 0 ? formatCLP(r.totalDebe) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right text-red-600 font-medium">
                          {r.totalHaber > 0 ? formatCLP(r.totalHaber) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right text-gray-900 font-medium">
                          {formatCLP(r.saldo)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        // Vista detalle: movimientos de una cuenta específica
        <div>
          <Link
            href={`/dashboard/empresa/${id}/mayor?periodo=${periodoActivo.anio}`}
            className="inline-flex items-center gap-1.5 text-sm text-gray-500
              hover:text-gray-900 transition-colors mb-4"
          >
            <ArrowLeft className="w-4 h-4" />
            Todas las cuentas
          </Link>

          <div className="bg-white rounded-2xl border border-gray-200 p-6 mb-6">
            <h2 className="font-semibold text-gray-900">
              {cuentaActiva.cuenta.codigo} · {cuentaActiva.cuenta.nombre}
            </h2>
            <div className="grid grid-cols-3 gap-4 mt-4">
              <div>
                <p className="text-xs text-gray-500">Total Debe</p>
                <p className="text-lg font-bold text-green-600">{formatCLP(cuentaActiva.totalDebe)}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Total Haber</p>
                <p className="text-lg font-bold text-red-600">{formatCLP(cuentaActiva.totalHaber)}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Saldo</p>
                <p className="text-lg font-bold text-gray-900">{formatCLP(cuentaActiva.saldo)}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            {cuentaActiva.movimientos.length === 0 ? (
              <div className="text-center py-16">
                <p className="text-gray-500 text-sm">Sin movimientos en esta cuenta</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
                      <th className="px-4 py-3 font-medium">Fecha</th>
                      <th className="px-4 py-3 font-medium">N°</th>
                      <th className="px-4 py-3 font-medium">Detalle</th>
                      <th className="px-4 py-3 font-medium text-right">Debe</th>
                      <th className="px-4 py-3 font-medium text-right">Haber</th>
                      <th className="px-4 py-3 font-medium text-right">Saldo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cuentaActiva.movimientos.map((m) => (
                      <tr key={m.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50">
                        <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                          {new Date(m.fecha + 'T00:00:00').toLocaleDateString('es-CL')}
                        </td>
                        <td className="px-4 py-3 text-gray-500">{m.n_comprobante || '—'}</td>
                        <td className="px-4 py-3 text-gray-900">{m.detalle}</td>
                        <td className="px-4 py-3 text-right text-green-600 font-medium">
                          {m.debe > 0 ? formatCLP(m.debe) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right text-red-600 font-medium">
                          {m.haber > 0 ? formatCLP(m.haber) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right text-gray-900 font-medium whitespace-nowrap">
                          {formatCLP(m.saldoAcumulado)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
