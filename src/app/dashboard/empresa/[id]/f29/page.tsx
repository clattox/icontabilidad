import { createClient } from '@/lib/supabase/server'
import { cargarParametros } from '@/lib/parametros'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, AlertTriangle, Receipt, CalendarClock } from 'lucide-react'
import { formatCLP, MESES } from '@/lib/utils'
import { calcularF29Anual, calcularPPM, proximoVencimientoF29 } from '@/lib/iva'
import ExportButtons from '@/components/ExportButtons'
import GraficoF29 from '@/components/f29/GraficoF29'
import PpmTasaForm from '@/components/f29/PpmTasaForm'
import DeclaracionF29 from '@/components/f29/DeclaracionF29'
import type { Empresa, Periodo, DocumentoCV, F29Declarado } from '@/types'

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
  const parametros = await cargarParametros(supabase)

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

  const { data: declaradosData } = await supabase
    .from('f29_declarados')
    .select('*')
    .eq('periodo_id', periodoActivo.id)
  const declarados = (declaradosData as F29Declarado[] | null) ?? []

  const emp = empresa as Empresa
  const todosDocs = (documentos as DocumentoCV[]) ?? []
  const hayDatos = todosDocs.length > 0

  const f29Anual = calcularF29Anual(todosDocs)
  const hoy = new Date()
  const mesDefault =
    periodoActivo.anio === hoy.getFullYear() ? hoy.getMonth() + 1 : f29Anual.findIndex((m) => m.debitoFiscal || m.creditoFiscal) + 1 || 1
  const mesActivo = mes ? Number(mes) : mesDefault
  const datoMes = f29Anual[mesActivo - 1]
  const tasaPPM = emp.ppm_tasa
  const ppmMes = calcularPPM(datoMes.baseImponible, tasaPPM)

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
          <h1 className="text-display font-semibold text-ink">Propuesta de F29</h1>
          <p className="text-muted text-sm mt-1">
            Cálculo informativo de IVA a partir del Libro de Compras y Ventas · Período {periodoActivo.anio}
          </p>
        </div>

        {periodos && periodos.length > 1 && (
          <div className="flex gap-2">
            {(periodos as Periodo[]).map((p) => (
              <Link
                key={p.id}
                href={`/dashboard/empresa/${id}/f29?periodo=${p.anio}`}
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
      </div>

      <div className="flex items-start gap-2 rounded-card border border-warning/25 bg-warning/[0.08] p-4 text-sm text-warning mb-6">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Esta propuesta es solo informativa, calculada con los documentos que registraste en el
          Libro de Compras y Ventas de iContabilidad. No reemplaza la declaración oficial en
          sii.cl — revisa y compara los montos antes de declarar.
        </span>
      </div>

      {(() => {
        const venc = proximoVencimientoF29(new Date(), parametros.diaCorte)
        if (venc.diasRestantes > 10) return null
        const urgente = venc.diasRestantes <= 3
        return (
          <div
            className={`flex items-start gap-2 rounded-card border p-4 text-sm mb-6 ${
              urgente
                ? 'border-danger/25 bg-danger/[0.08] text-danger'
                : 'border-warning/25 bg-warning/[0.08] text-warning'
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
        <div className="bg-surface rounded-card border border-border text-center py-16">
          <Receipt className="w-10 h-10 text-muted mx-auto mb-3" />
          <p className="text-muted text-sm">Aún no hay documentos registrados en este período</p>
          <Link
            href={`/dashboard/empresa/${id}/libro-cv?periodo=${periodoActivo.anio}`}
            className="inline-block mt-4 text-sm text-brand hover:text-brand-hover font-medium
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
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
                  className={`px-3 py-1.5 rounded-control text-xs transition-colors
                    focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)] ${
                    mesActivo === numero
                      ? 'bg-brand text-white font-medium'
                      : tieneDatos
                        ? 'bg-surface border border-border text-ink font-medium hover:bg-background'
                        : 'bg-surface border border-border text-muted hover:bg-background'
                  }`}
                >
                  {declarados.some((d) => d.mes === numero) ? '✓ ' : ''}
                  {nombre.slice(0, 3)}
                </Link>
              )
            })}
          </div>

          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-muted">
              {MESES[mesActivo - 1]} {periodoActivo.anio}
            </h2>
            <ExportButtons
              filename={`f29-${emp.razon_social}-${periodoActivo.anio}`}
              sheetName="F29"
              data={[
                ['Mes', 'Base Imponible', 'Débito Fiscal', 'Crédito Fiscal', 'Remanente Anterior', 'IVA a Pagar', `PPM (${tasaPPM ?? 0}%)`, 'Remanente Nuevo'],
                ...f29Anual.map((m) => [
                  MESES[m.mes - 1],
                  m.baseImponible,
                  m.debitoFiscal,
                  m.creditoFiscal,
                  m.remanenteAnterior,
                  m.ivaAPagar,
                  calcularPPM(m.baseImponible, tasaPPM),
                  m.remanenteNuevo,
                ]),
              ]}
            />
          </div>

          <DeclaracionF29
            empresaId={emp.id}
            periodoId={periodoActivo.id}
            mes={mesActivo}
            mesNombre={MESES[mesActivo - 1]}
            anio={periodoActivo.anio}
            declarado={declarados.find((d) => d.mes === mesActivo) ?? null}
            actual={{
              base_imponible: datoMes.baseImponible,
              debito_fiscal: datoMes.debitoFiscal,
              credito_fiscal: datoMes.creditoFiscal,
              remanente_anterior: datoMes.remanenteAnterior,
              iva_a_pagar: datoMes.ivaAPagar,
              remanente_nuevo: datoMes.remanenteNuevo,
              ppm_tasa: tasaPPM,
              ppm_monto: ppmMes,
            }}
          />

          {/* Resumen del mes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-surface border border-border rounded-card p-5">
              <p className="text-xs font-medium text-muted mb-1">Base imponible (ventas netas)</p>
              <p className="text-xl font-semibold text-ink tabular-nums">{formatCLP(datoMes.baseImponible)}</p>
            </div>
            <div className="bg-surface border border-border rounded-card p-5">
              <p className="text-xs font-medium text-muted mb-1">Débito Fiscal (IVA Ventas)</p>
              <p className="text-xl font-semibold text-ink tabular-nums">{formatCLP(datoMes.debitoFiscal)}</p>
            </div>
            <div className="bg-surface border border-border rounded-card p-5">
              <p className="text-xs font-medium text-muted mb-1">Crédito Fiscal (IVA Compras)</p>
              <p className="text-xl font-semibold text-ink tabular-nums">{formatCLP(datoMes.creditoFiscal)}</p>
            </div>
            <div className="bg-surface border border-border rounded-card p-5">
              <p className="text-xs font-medium text-muted mb-1">Remanente mes anterior</p>
              <p className="text-xl font-semibold text-ink tabular-nums">{formatCLP(datoMes.remanenteAnterior)}</p>
            </div>
            <div
              className={`border rounded-card p-5 ${
                datoMes.ivaAPagar > 0 ? 'bg-danger/[0.08] border-danger/20' : 'bg-success/[0.08] border-success/20'
              }`}
            >
              <p
                className={`text-xs font-medium mb-1 ${
                  datoMes.ivaAPagar > 0 ? 'text-danger' : 'text-success'
                }`}
              >
                {datoMes.ivaAPagar > 0 ? 'IVA a pagar' : 'Remanente a favor'}
              </p>
              <p
                className={`text-xl font-semibold tabular-nums ${
                  datoMes.ivaAPagar > 0 ? 'text-danger' : 'text-success'
                }`}
              >
                {formatCLP(datoMes.ivaAPagar > 0 ? datoMes.ivaAPagar : datoMes.remanenteNuevo)}
              </p>
            </div>
          </div>

          {/* PPM */}
          <div className="bg-surface border border-border rounded-card p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <p className="text-xs font-medium text-muted mb-1">
                  PPM {tasaPPM == null ? '' : `(${String(tasaPPM).replace('.', ',')} % de la base imponible)`}
                </p>
                <p className="text-xl font-semibold text-ink tabular-nums">
                  {tasaPPM == null ? 'Sin tasa' : formatCLP(ppmMes)}
                </p>
              </div>
              {tasaPPM != null && (
                <div>
                  <p className="text-xs font-medium text-muted mb-1">IVA a pagar + PPM</p>
                  <p className="text-xl font-semibold text-ink tabular-nums">{formatCLP(datoMes.ivaAPagar + ppmMes)}</p>
                </div>
              )}
            </div>
            <PpmTasaForm empresaId={emp.id} tasaInicial={tasaPPM} />
            <p className="text-xs text-muted">
              El PPM se calcula como tasa × base imponible del mes. La tasa que corresponde a tu cliente la fija el SII
              (aparece en su declaración anterior); verifícala antes de declarar.
            </p>
          </div>

          {/* Gráfico anual */}
          <GraficoF29 datos={f29Anual} />

          {/* Tabla anual */}
          <div className="bg-surface rounded-card border border-border overflow-hidden">
            <div className="px-5 py-4 border-b border-border">
              <h2 className="font-semibold text-ink text-sm">Resumen anual</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted text-xs border-b border-border">
                    <th className="px-5 py-2 font-medium">Mes</th>
                    <th className="px-3 py-2 font-medium text-right">Base Imponible</th>
                    <th className="px-3 py-2 font-medium text-right">Débito Fiscal</th>
                    <th className="px-3 py-2 font-medium text-right">Crédito Fiscal</th>
                    <th className="px-3 py-2 font-medium text-right">Remanente Ant.</th>
                    <th className="px-3 py-2 font-medium text-right">IVA a Pagar</th>
                    <th className="px-3 py-2 font-medium text-right">PPM</th>
                    <th className="px-5 py-2 font-medium text-right">Remanente Nuevo</th>
                  </tr>
                </thead>
                <tbody>
                  {f29Anual.map((m) => (
                    <tr
                      key={m.mes}
                      className={`border-b border-border last:border-0 transition-colors ${
                        m.mes === mesActivo ? 'bg-brand/[0.05]' : ''
                      }`}
                    >
                      <td className="px-5 py-2.5 text-ink">{MESES[m.mes - 1]}</td>
                      <td className="px-3 py-2.5 text-right text-ink tabular-nums">{formatCLP(m.baseImponible)}</td>
                      <td className="px-3 py-2.5 text-right text-ink tabular-nums">{formatCLP(m.debitoFiscal)}</td>
                      <td className="px-3 py-2.5 text-right text-ink tabular-nums">{formatCLP(m.creditoFiscal)}</td>
                      <td className="px-3 py-2.5 text-right text-muted tabular-nums">{formatCLP(m.remanenteAnterior)}</td>
                      <td className="px-3 py-2.5 text-right font-medium text-danger tabular-nums">
                        {m.ivaAPagar > 0 ? formatCLP(m.ivaAPagar) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right text-ink tabular-nums">
                        {tasaPPM != null && m.baseImponible > 0 ? formatCLP(calcularPPM(m.baseImponible, tasaPPM)) : '—'}
                      </td>
                      <td className="px-5 py-2.5 text-right font-medium text-success tabular-nums">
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
