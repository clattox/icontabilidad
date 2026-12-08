import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, BarChart2, TrendingUp, TrendingDown, AlertTriangle } from 'lucide-react'
import { formatCLP } from '@/lib/utils'
import ExportButtons from '@/components/ExportButtons'
import type { Empresa, Periodo, PlanCuenta, Movimiento } from '@/types'

export default async function BalancePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ periodo?: string; vista?: string }>
}) {
  const { id } = await params
  const { periodo, vista } = await searchParams
  const vistaActiva = vista === 'clasico' ? 'clasico' : 'resultados'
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

  const lineasIngreso = todasCuentas
    .filter((c) => c.tipo === 'resultado')
    .map((c) => ({
      cuenta: c,
      total: todosMovimientos
        .filter((m) => m.cuenta_id === c.id)
        .reduce((acc, m) => acc + (m.debe || 0), 0),
    }))
    .filter((l) => l.total > 0)
    .sort((a, b) => b.total - a.total)

  const lineasEgreso = todasCuentas
    .filter((c) => c.tipo === 'resultado')
    .map((c) => ({
      cuenta: c,
      total: todosMovimientos
        .filter((m) => m.cuenta_id === c.id)
        .reduce((acc, m) => acc + (m.haber || 0), 0),
    }))
    .filter((l) => l.total > 0)
    .sort((a, b) => b.total - a.total)

  const totalIngresos = lineasIngreso.reduce((acc, l) => acc + l.total, 0)
  const totalEgresos = lineasEgreso.reduce((acc, l) => acc + l.total, 0)
  const utilidad = totalIngresos - totalEgresos

  // --- Vista clásica (Activo / Pasivo) ---
  const lineasActivo = todasCuentas
    .filter((c) => c.tipo === 'activo')
    .map((c) => {
      const movs = todosMovimientos.filter((m) => m.cuenta_id === c.id)
      const saldo = movs.reduce((acc, m) => acc + (m.debe || 0) - (m.haber || 0), 0)
      return { cuenta: c, saldo }
    })
    .filter((l) => l.saldo !== 0)
    .sort((a, b) => a.cuenta.codigo.localeCompare(b.cuenta.codigo))

  const lineasPasivo = todasCuentas
    .filter((c) => c.tipo === 'pasivo')
    .map((c) => {
      const movs = todosMovimientos.filter((m) => m.cuenta_id === c.id)
      const saldo = movs.reduce((acc, m) => acc + (m.haber || 0) - (m.debe || 0), 0)
      return { cuenta: c, saldo }
    })
    .filter((l) => l.saldo !== 0)
    .sort((a, b) => a.cuenta.codigo.localeCompare(b.cuenta.codigo))

  const totalActivo = lineasActivo.reduce((acc, l) => acc + l.saldo, 0)
  const totalPasivo = lineasPasivo.reduce((acc, l) => acc + l.saldo, 0)
  const totalPasivoYPatrimonio = totalPasivo + utilidad
  const diferencia = totalActivo - totalPasivoYPatrimonio
  const hayDatosClasico = lineasActivo.length > 0 || lineasPasivo.length > 0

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
          <h1 className="text-xl font-bold text-gray-900">Balance General</h1>
          <p className="text-gray-500 text-sm mt-1">
            {vistaActiva === 'resultados' ? 'Estado de resultados' : 'Activo / Pasivo'} · Período {periodoActivo.anio}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {periodos && periodos.length > 1 && (
            <div className="flex gap-2">
              {(periodos as Periodo[]).map((p) => (
                <Link
                  key={p.id}
                  href={`/dashboard/empresa/${id}/balance?periodo=${p.anio}&vista=${vistaActiva}`}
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
          {vistaActiva === 'resultados' && (lineasIngreso.length > 0 || lineasEgreso.length > 0) && (
            <ExportButtons
              filename={`estado-resultados-${emp.razon_social}-${periodoActivo.anio}`}
              sheetName="Estado Resultados"
              data={[
                ['Tipo', 'Cuenta', 'Monto'],
                ...lineasIngreso.map((l) => ['Ingreso', `${l.cuenta.codigo} · ${l.cuenta.nombre}`, l.total]),
                ['Ingreso', 'Total Ingresos', totalIngresos],
                ...lineasEgreso.map((l) => ['Egreso', `${l.cuenta.codigo} · ${l.cuenta.nombre}`, l.total]),
                ['Egreso', 'Total Egresos', totalEgresos],
                [utilidad >= 0 ? 'Utilidad' : 'Pérdida', 'Resultado del período', Math.abs(utilidad)],
              ]}
            />
          )}
          {vistaActiva === 'clasico' && hayDatosClasico && (
            <ExportButtons
              filename={`balance-clasico-${emp.razon_social}-${periodoActivo.anio}`}
              sheetName="Balance Clasico"
              data={[
                ['Sección', 'Cuenta', 'Monto'],
                ...lineasActivo.map((l) => ['Activo', `${l.cuenta.codigo} · ${l.cuenta.nombre}`, l.saldo]),
                ['Activo', 'Total Activo', totalActivo],
                ...lineasPasivo.map((l) => ['Pasivo', `${l.cuenta.codigo} · ${l.cuenta.nombre}`, l.saldo]),
                ['Pasivo', 'Resultado del Ejercicio', utilidad],
                ['Pasivo', 'Total Pasivo y Patrimonio', totalPasivoYPatrimonio],
              ]}
            />
          )}
        </div>
      </div>

      {/* Pestañas */}
      <div className="flex gap-2 mb-6 print:hidden">
        <Link
          href={`/dashboard/empresa/${id}/balance?periodo=${periodoActivo.anio}&vista=resultados`}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            vistaActiva === 'resultados'
              ? 'bg-gray-900 text-white'
              : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
          }`}
        >
          Estado de Resultados
        </Link>
        <Link
          href={`/dashboard/empresa/${id}/balance?periodo=${periodoActivo.anio}&vista=clasico`}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            vistaActiva === 'clasico'
              ? 'bg-gray-900 text-white'
              : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
          }`}
        >
          Balance Clásico (Activo/Pasivo)
        </Link>
      </div>

      {vistaActiva === 'resultados' ? (
        lineasIngreso.length === 0 && lineasEgreso.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 text-center py-16">
            <BarChart2 className="w-10 h-10 text-gray-300 mx-auto mb-3" />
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
          <div className="space-y-6">
            {/* Resumen */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-gray-200 rounded-xl p-5">
                <div className="flex items-center gap-2 text-green-600 mb-1">
                  <TrendingUp className="w-4 h-4" />
                  <span className="text-xs font-medium">Total Ingresos</span>
                </div>
                <p className="text-xl font-bold text-gray-900">{formatCLP(totalIngresos)}</p>
              </div>
              <div className="bg-white border border-gray-200 rounded-xl p-5">
                <div className="flex items-center gap-2 text-red-600 mb-1">
                  <TrendingDown className="w-4 h-4" />
                  <span className="text-xs font-medium">Total Egresos</span>
                </div>
                <p className="text-xl font-bold text-gray-900">{formatCLP(totalEgresos)}</p>
              </div>
              <div className={`border rounded-xl p-5 ${
                utilidad >= 0 ? 'bg-blue-50 border-blue-200' : 'bg-red-50 border-red-200'
              }`}>
                <div className={`flex items-center gap-2 mb-1 ${
                  utilidad >= 0 ? 'text-blue-700' : 'text-red-700'
                }`}>
                  <BarChart2 className="w-4 h-4" />
                  <span className="text-xs font-medium">
                    {utilidad >= 0 ? 'Utilidad del período' : 'Pérdida del período'}
                  </span>
                </div>
                <p className={`text-xl font-bold ${utilidad >= 0 ? 'text-blue-900' : 'text-red-900'}`}>
                  {formatCLP(Math.abs(utilidad))}
                </p>
              </div>
            </div>

            {/* Detalle Ingresos */}
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100 bg-green-50/50">
                <h2 className="font-semibold text-gray-900 text-sm">Ingresos</h2>
              </div>
              {lineasIngreso.length === 0 ? (
                <p className="text-gray-400 text-sm px-5 py-6">Sin ingresos registrados</p>
              ) : (
                <table className="w-full text-sm">
                  <tbody>
                    {lineasIngreso.map((l) => (
                      <tr key={l.cuenta.id} className="border-b border-gray-100 last:border-0">
                        <td className="px-5 py-3 text-gray-700">
                          {l.cuenta.codigo} · {l.cuenta.nombre}
                        </td>
                        <td className="px-5 py-3 text-right text-green-600 font-medium">
                          {formatCLP(l.total)}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-gray-50">
                      <td className="px-5 py-3 font-semibold text-gray-900">Total Ingresos</td>
                      <td className="px-5 py-3 text-right font-semibold text-gray-900">
                        {formatCLP(totalIngresos)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              )}
            </div>

            {/* Detalle Egresos */}
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100 bg-red-50/50">
                <h2 className="font-semibold text-gray-900 text-sm">Egresos</h2>
              </div>
              {lineasEgreso.length === 0 ? (
                <p className="text-gray-400 text-sm px-5 py-6">Sin egresos registrados</p>
              ) : (
                <table className="w-full text-sm">
                  <tbody>
                    {lineasEgreso.map((l) => (
                      <tr key={l.cuenta.id} className="border-b border-gray-100 last:border-0">
                        <td className="px-5 py-3 text-gray-700">
                          {l.cuenta.codigo} · {l.cuenta.nombre}
                        </td>
                        <td className="px-5 py-3 text-right text-red-600 font-medium">
                          {formatCLP(l.total)}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-gray-50">
                      <td className="px-5 py-3 font-semibold text-gray-900">Total Egresos</td>
                      <td className="px-5 py-3 text-right font-semibold text-gray-900">
                        {formatCLP(totalEgresos)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )
      ) : !hayDatosClasico ? (
        <div className="bg-white rounded-2xl border border-gray-200 text-center py-16">
          <BarChart2 className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 text-sm">
            Aún no hay cuentas de Activo o Pasivo con movimientos
          </p>
          <Link
            href={`/dashboard/empresa/${id}/cuentas`}
            className="inline-block mt-4 text-sm text-blue-600 hover:text-blue-700 font-medium"
          >
            Ir al Plan de Cuentas a crear cuentas de Activo/Pasivo
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Encabezado tipo formulario SII */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6 text-sm">
            <p className="font-semibold text-gray-900">BALANCE GENERAL</p>
            <p className="text-gray-500 mt-1">
              Ejercicio comprendido entre el 01 de enero y el 31 de diciembre de {periodoActivo.anio}
            </p>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1 mt-4 text-gray-600">
              <p><span className="text-gray-400">Razón Social:</span> {emp.razon_social}</p>
              <p><span className="text-gray-400">R.U.T.:</span> {emp.rut}</p>
              <p><span className="text-gray-400">Giro:</span> {emp.giro || '—'}</p>
              <p><span className="text-gray-400">Dirección:</span> {emp.direccion || '—'}</p>
              <p><span className="text-gray-400">Ciudad:</span> {emp.ciudad || '—'}</p>
            </div>
          </div>

          {diferencia !== 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                El Activo y el Pasivo + Patrimonio no cuadran por {formatCLP(Math.abs(diferencia))}.
                Esto suele pasar cuando falta registrar el Capital inicial u otras cuentas de
                Activo/Pasivo en el Plan de Cuentas.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Activo */}
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100 bg-blue-50/50">
                <h2 className="font-semibold text-gray-900 text-sm">Activo</h2>
              </div>
              <table className="w-full text-sm">
                <tbody>
                  {lineasActivo.map((l) => (
                    <tr key={l.cuenta.id} className="border-b border-gray-100 last:border-0">
                      <td className="px-5 py-3 text-gray-700">
                        {l.cuenta.codigo} · {l.cuenta.nombre}
                      </td>
                      <td className="px-5 py-3 text-right text-gray-900 font-medium">
                        {formatCLP(l.saldo)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-gray-50">
                    <td className="px-5 py-3 font-semibold text-gray-900">Total Activo</td>
                    <td className="px-5 py-3 text-right font-semibold text-gray-900">
                      {formatCLP(totalActivo)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Pasivo + Patrimonio */}
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100 bg-purple-50/50">
                <h2 className="font-semibold text-gray-900 text-sm">Pasivo y Patrimonio</h2>
              </div>
              <table className="w-full text-sm">
                <tbody>
                  {lineasPasivo.map((l) => (
                    <tr key={l.cuenta.id} className="border-b border-gray-100 last:border-0">
                      <td className="px-5 py-3 text-gray-700">
                        {l.cuenta.codigo} · {l.cuenta.nombre}
                      </td>
                      <td className="px-5 py-3 text-right text-gray-900 font-medium">
                        {formatCLP(l.saldo)}
                      </td>
                    </tr>
                  ))}
                  <tr className="border-b border-gray-100">
                    <td className="px-5 py-3 text-gray-700">
                      Resultado del Ejercicio ({utilidad >= 0 ? 'Utilidad' : 'Pérdida'})
                    </td>
                    <td className="px-5 py-3 text-right text-gray-900 font-medium">
                      {formatCLP(utilidad)}
                    </td>
                  </tr>
                  <tr className="bg-gray-50">
                    <td className="px-5 py-3 font-semibold text-gray-900">Total Pasivo y Patrimonio</td>
                    <td className="px-5 py-3 text-right font-semibold text-gray-900">
                      {formatCLP(totalPasivoYPatrimonio)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
