import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, AlertTriangle, Receipt, CalendarClock } from 'lucide-react'
import { formatCLP, MESES } from '@/lib/utils'
import { calcularF29Anual, proximoVencimientoF29 } from '@/lib/iva'
import ExportButtons from '@/components/ExportButtons'
import GraficoF29 from '@/components/f29/GraficoF29'
import type { Empresa, Periodo, DocumentoCV } from '@/types'

export default async function F29Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ periodo?: string; mes?: string }>
}) {
  const { id } = await params
  const { periodo, mes } = await searchParams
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

  const { data: documentos } = await supabase
    .from('documentos_cv')
    .select('*')
    .eq('periodo_id', periodoActivo.id)

  const emp = empresa as Empresa
  const todosDocs = (documentos as DocumentoCV[]) ?? []
  const hayDatos = todosDocs.length > 0

  const f29Anual = calcularF29Anual(todosDocs)
  const hoy = new Date()
  const mesDefault =
    periodoActivo.anio === hoy.getFullYear() ? hoy.getMonth() + 1 : f29Anual.findIndex((m) => m.debitoFiscal || m.creditoFiscal) + 1 || 1
  const mesActivo = mes ? Number(mes) : mesDefault
  const datoMes = f29Anual[mesActivo - 1]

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
          <h1 className="text-xl font-bold text-gray-900">Propuesta de F29</h1>
          <p className="text-gray-500 text-sm mt-1">
            Cálculo informativo de IVA a partir del Libro de Compras y Ventas · Período {periodoActivo.anio}
          </p>
        </div>

        {periodos && periodos.length > 1 && (
          <div className="flex gap-2">
            {(periodos as Periodo[]).map((p) => (
              <Link
                key={p.id}
                href={`/dashboard/empresa/${id}/f29?periodo=${p.anio}`}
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
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 mb-6">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Esta propuesta es solo informativa, calculada con los documentos que registraste en el
          Libro de Compras y Ventas de iContabilidad. No reemplaza la declaración oficial en
          sii.cl — revisa y compara los montos antes de declarar.
        </span>
      </div>

      {(() => {
        const venc = proximoVencimientoF29()
        if (venc.diasRestantes > 10) return null
        const urgente = venc.diasRestantes <= 3
        return (
          <div
            className={`flex items-start gap-2 rounded-xl border p-4 text-sm mb-6 ${
              urgente
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-orange-200 bg-orange-50 text-orange-800'
            }`}
          >
            <CalendarClock className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {venc.diasRestantes < 0
                ? `El F29 de ${venc.mesDeclarado} ya debería estar declarado (venció el ${venc.fecha.toLocaleDateString('es-CL')}).`
                : venc.diasRestantes === 0
                  ? `El F29 de ${venc.mesDeclarado} vence hoy (${venc.fecha.toLocaleDateString('es-CL')}).`
                  : `Quedan ${venc.diasRestantes} día${venc.diasRestantes === 1 ? '' : 's'} para declarar el F29 de ${venc.mesDeclarado} (vencimiento aprox. ${venc.fecha.toLocaleDateString('es-CL')}).`}{' '}
              El día exacto puede variar según tu RUT o si declaras por Internet — confírmalo en el calendario tributario de sii.cl.
            </span>
          </div>
        )
      })()}

      {!hayDatos ? (
        <div className="bg-white rounded-2xl border border-gray-200 text-center py-16">
          <Receipt className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 text-sm">Aún no hay documentos registrados en este período</p>
          <Link
            href={`/dashboard/empresa/${id}/libro-cv?periodo=${periodoActivo.anio}`}
            className="inline-block mt-4 text-sm text-blue-600 hover:text-blue-700 font-medium"
          >
            Ir al Libro de Compras y Ventas
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Selector de mes */}
          <div className="flex flex-wrap gap-1.5 print:hidden">
            {MESES.map((nombre, i) => {
              const numero = i + 1
              const m = f29Anual[i]
              const tieneDatos = m.debitoFiscal > 0 || m.creditoFiscal > 0
              return (
                <Link
                  key={numero}
                  href={`/dashboard/empresa/${id}/f29?periodo=${periodoActivo.anio}&mes=${numero}`}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    mesActivo === numero
                      ? 'bg-gray-900 text-white'
                      : tieneDatos
                        ? 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                        : 'bg-white border border-gray-200 text-gray-500 hover:bg-gray-50'
                  }`}
                >
                  {nombre.slice(0, 3)}
                </Link>
              )
            })}
          </div>

          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-gray-500">
              {MESES[mesActivo - 1]} {periodoActivo.anio}
            </h2>
            <ExportButtons
              filename={`f29-${emp.razon_social}-${periodoActivo.anio}`}
              sheetName="F29"
              data={[
                ['Mes', 'Débito Fiscal', 'Crédito Fiscal', 'Remanente Anterior', 'IVA a Pagar', 'Remanente Nuevo'],
                ...f29Anual.map((m) => [
                  MESES[m.mes - 1],
                  m.debitoFiscal,
                  m.creditoFiscal,
                  m.remanenteAnterior,
                  m.ivaAPagar,
                  m.remanenteNuevo,
                ]),
              ]}
            />
          </div>

          {/* Resumen del mes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-gray-200 rounded-xl p-5">
              <p className="text-xs font-medium text-gray-500 mb-1">Débito Fiscal (IVA Ventas)</p>
              <p className="text-xl font-bold text-gray-900">{formatCLP(datoMes.debitoFiscal)}</p>
            </div>
            <div className="bg-white border border-gray-200 rounded-xl p-5">
              <p className="text-xs font-medium text-gray-500 mb-1">Crédito Fiscal (IVA Compras)</p>
              <p className="text-xl font-bold text-gray-900">{formatCLP(datoMes.creditoFiscal)}</p>
            </div>
            <div className="bg-white border border-gray-200 rounded-xl p-5">
              <p className="text-xs font-medium text-gray-500 mb-1">Remanente mes anterior</p>
              <p className="text-xl font-bold text-gray-900">{formatCLP(datoMes.remanenteAnterior)}</p>
            </div>
            <div
              className={`border rounded-xl p-5 ${
                datoMes.ivaAPagar > 0 ? 'bg-red-50 border-red-200' : 'bg-blue-50 border-blue-200'
              }`}
            >
              <p
                className={`text-xs font-medium mb-1 ${
                  datoMes.ivaAPagar > 0 ? 'text-red-700' : 'text-blue-700'
                }`}
              >
                {datoMes.ivaAPagar > 0 ? 'IVA a pagar' : 'Remanente a favor'}
              </p>
              <p
                className={`text-xl font-bold ${
                  datoMes.ivaAPagar > 0 ? 'text-red-900' : 'text-blue-900'
                }`}
              >
                {formatCLP(datoMes.ivaAPagar > 0 ? datoMes.ivaAPagar : datoMes.remanenteNuevo)}
              </p>
            </div>
          </div>

          {/* Gráfico anual */}
          <GraficoF29 datos={f29Anual} />

          {/* Tabla anual */}
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 bg-gray-50/50">
              <h2 className="font-semibold text-gray-900 text-sm">Resumen anual</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-400 text-xs border-b border-gray-100">
                    <th className="px-5 py-2 font-medium">Mes</th>
                    <th className="px-3 py-2 font-medium text-right">Débito Fiscal</th>
                    <th className="px-3 py-2 font-medium text-right">Crédito Fiscal</th>
                    <th className="px-3 py-2 font-medium text-right">Remanente Ant.</th>
                    <th className="px-3 py-2 font-medium text-right">IVA a Pagar</th>
                    <th className="px-5 py-2 font-medium text-right">Remanente Nuevo</th>
                  </tr>
                </thead>
                <tbody>
                  {f29Anual.map((m) => (
                    <tr
                      key={m.mes}
                      className={`border-b border-gray-100 last:border-0 ${
                        m.mes === mesActivo ? 'bg-blue-50/50' : ''
                      }`}
                    >
                      <td className="px-5 py-2.5 text-gray-700">{MESES[m.mes - 1]}</td>
                      <td className="px-3 py-2.5 text-right text-gray-900">{formatCLP(m.debitoFiscal)}</td>
                      <td className="px-3 py-2.5 text-right text-gray-900">{formatCLP(m.creditoFiscal)}</td>
                      <td className="px-3 py-2.5 text-right text-gray-500">{formatCLP(m.remanenteAnterior)}</td>
                      <td className="px-3 py-2.5 text-right font-medium text-red-600">
                        {m.ivaAPagar > 0 ? formatCLP(m.ivaAPagar) : '—'}
                      </td>
                      <td className="px-5 py-2.5 text-right font-medium text-blue-600">
                        {m.remanenteNuevo > 0 ? formatCLP(m.remanenteNuevo) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
