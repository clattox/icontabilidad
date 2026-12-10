import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, FileText, BookOpen, BarChart2, Upload, ScrollText, Table2, Receipt, Calculator, Award, History, Users, ChevronDown, Wallet } from 'lucide-react'
import { formatCLP } from '@/lib/utils'
import VaciarEmpresa from '@/components/empresa/VaciarEmpresa'
import RestaurarRespaldo from '@/components/empresa/RestaurarRespaldo'
import type { Empresa, Movimiento, DocumentoCV } from '@/types'

const MODULOS = [
  { href: 'libro-cv', icon: Receipt, label: 'Libro Compras y Ventas', hint: 'Facturas y boletas' },
  { href: 'f29', icon: Calculator, label: 'Propuesta F29', hint: 'Cálculo de IVA mensual' },
  { href: 'cobrar-pagar', icon: Wallet, label: 'Por cobrar y por pagar', hint: 'Facturas a crédito pendientes' },
  { href: 'caja', icon: FileText, label: 'Caja Americano', hint: 'Ver movimientos' },
  { href: 'mayor', icon: BookOpen, label: 'Libro Mayor', hint: 'Ver por cuenta' },
  { href: 'diario', icon: ScrollText, label: 'Libro Diario', hint: 'Orden cronológico' },
  { href: 'balance', icon: BarChart2, label: 'Balance General', hint: 'Estado de resultados' },
  { href: 'importar', icon: Upload, label: 'Importar Excel', hint: 'Cargar planilla existente' },
  { href: 'resumen', icon: Table2, label: 'Resumen Mensual', hint: '12 meses por cuenta' },
  { href: 'honorarios', icon: Award, label: 'Certificado Honorarios', hint: 'Por persona y año' },
  { href: 'remuneraciones', icon: Users, label: 'Remuneraciones', hint: 'Trabajadores y liquidaciones' },
] as const

interface ActividadItem {
  id: string
  tipo: 'movimiento' | 'documento'
  fecha: string
  descripcion: string
  monto: number
  esNuevo: boolean
}

export default async function EmpresaPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()

  const { data: empresa } = await supabase
    .from('empresas')
    .select('*')
    .eq('id', id)
    .single()

  if (!empresa) notFound()

  const emp = empresa as Empresa

  // "Vacía" = sin documentos, asientos ni trabajadores (queda así tras "Borrar todos los datos").
  const conteosVacia = await Promise.all(
    (['documentos_cv', 'movimientos', 'empleados'] as const).map((t) =>
      supabase.from(t).select('id', { count: 'exact', head: true }).eq('empresa_id', id)
    )
  )
  const empresaVacia = conteosVacia.every((r) => !r.error && (r.count ?? 0) === 0)
  const anioActual = new Date().getFullYear()

  // Obtener períodos disponibles
  const { data: periodos } = await supabase
    .from('periodos')
    .select('*')
    .eq('empresa_id', id)
    .order('anio', { ascending: false })

  const [{ data: movsRecientes }, { data: docsRecientes }] = await Promise.all([
    supabase
      .from('movimientos')
      .select('id, fecha, detalle, debe, haber, created_at, updated_at')
      .eq('empresa_id', id)
      .order('updated_at', { ascending: false })
      .limit(8),
    supabase
      .from('documentos_cv')
      .select('id, fecha, tipo, tipo_doc, razon_social_contraparte, rut_contraparte, total, created_at, updated_at')
      .eq('empresa_id', id)
      .order('updated_at', { ascending: false })
      .limit(8),
  ])

  const actividad: ActividadItem[] = [
    ...((movsRecientes as (Movimiento & { updated_at: string; created_at: string })[]) ?? []).map((m) => ({
      id: `mov-${m.id}`,
      tipo: 'movimiento' as const,
      fecha: m.updated_at,
      descripcion: m.detalle || '(sin detalle)',
      monto: m.debe || m.haber || 0,
      esNuevo: m.created_at === m.updated_at,
    })),
    ...((docsRecientes as (DocumentoCV & { updated_at: string; created_at: string })[]) ?? []).map((d) => ({
      id: `doc-${d.id}`,
      tipo: 'documento' as const,
      fecha: d.updated_at,
      descripcion: `${d.tipo === 'venta' ? 'Venta' : 'Compra'} · ${d.razon_social_contraparte || d.rut_contraparte || 'sin contraparte'}`,
      monto: d.total || 0,
      esNuevo: d.created_at === d.updated_at,
    })),
  ]
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
    .slice(0, 10)

  return (
    <div>
      {/* Breadcrumb */}
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-2 rounded-control border border-brand bg-brand px-4 py-2
          text-sm font-semibold text-white shadow-sm hover:bg-brand-hover hover:shadow transition mb-6
          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver a Mis Empresas
      </Link>

      {/* Header empresa */}
      <div className="flex items-start justify-between gap-4 mb-8">
        <div>
          <h1 className="text-display font-semibold text-ink">{emp.razon_social}</h1>
          <p className="text-muted text-sm mt-1">
            RUT {emp.rut}
            {emp.giro && <> · {emp.giro}</>}
            {emp.ciudad && <> · {emp.ciudad}</>}
          </p>
        </div>
        <Link
          href={`/dashboard/empresa/${id}/cuentas`}
          className="text-sm text-brand hover:text-brand-hover font-medium whitespace-nowrap pt-1
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
        >
          Plan de Cuentas
        </Link>
      </div>

      {/* Accesos rápidos */}
      <div className="bg-surface rounded-card border border-border divide-y divide-border sm:divide-y-0 sm:grid sm:grid-cols-2 lg:grid-cols-5 mb-8">
        {MODULOS.map(({ href, icon: Icon, label, hint }) => (
          <Link
            key={href}
            href={`/dashboard/empresa/${id}/${href}`}
            className="flex sm:flex-col items-center sm:items-start gap-3 sm:gap-0 px-4 py-3.5 sm:p-5
              hover:bg-background active:bg-border/30 transition-colors
              focus-visible:relative focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          >
            <Icon className="w-5 h-5 text-muted sm:mb-3 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-medium text-ink text-sm">{label}</h3>
              <p className="text-muted text-xs mt-0.5">{hint}</p>
            </div>
          </Link>
        ))}
      </div>

      {/* Actividad reciente */}
      <details className="group bg-surface rounded-card border border-border mb-6 overflow-hidden [&_summary::-webkit-details-marker]:hidden">
        <summary
          className="flex items-center justify-between gap-2 p-6 cursor-pointer list-none
            hover:bg-background transition-colors
            focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-focus)]"
        >
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-muted" />
            <h2 className="font-semibold text-ink">Actividad reciente</h2>
            {actividad.length > 0 && (
              <span className="text-xs text-muted">({actividad.length})</span>
            )}
          </div>
          <ChevronDown className="w-4 h-4 text-muted shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <div className="px-6 pb-6">
          {actividad.length === 0 ? (
            <p className="text-muted text-sm">Aún no hay movimientos ni documentos registrados.</p>
          ) : (
            <div className="divide-y divide-border -mx-3">
              {actividad.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between py-2.5 px-3 hover:bg-background transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded-pill border ${
                        a.esNuevo
                          ? 'bg-success/[0.08] text-success border-success/20'
                          : 'bg-background text-muted border-border'
                      }`}
                    >
                      {a.esNuevo ? 'Nuevo' : 'Editado'}
                    </span>
                    <span className="text-sm text-ink truncate">{a.descripcion}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm text-ink font-medium tabular-nums">{formatCLP(a.monto)}</span>
                    <span className="text-xs text-muted w-24 text-right tabular-nums">
                      {new Date(a.fecha).toLocaleString('es-CL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </details>

      {/* Períodos */}
      <div className="bg-surface rounded-card border border-border p-6">
        <h2 className="font-semibold text-ink mb-4">Períodos contables</h2>
        {!periodos || periodos.length === 0 ? (
          <p className="text-muted text-sm">No hay períodos registrados.</p>
        ) : (
          <div className="divide-y divide-border -mx-3">
            {periodos.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between py-3 px-3"
              >
                <div>
                  <span className="font-medium text-ink tabular-nums">{p.anio}</span>
                  {p.anio === anioActual && (
                    <span className="ml-2 text-xs bg-brand/[0.08] text-brand px-2 py-0.5 rounded-pill">
                      Año en curso
                    </span>
                  )}
                  {p.cerrado && (
                    <span className="ml-2 text-xs bg-background text-muted px-2 py-0.5 rounded-pill border border-border">
                      Cerrado
                    </span>
                  )}
                </div>
                <span className="text-xs text-muted">12 meses</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <VaciarEmpresa
        empresaId={id}
        razonSocial={emp.razon_social}
        entre={<RestaurarRespaldo empresaId={id} rutEmpresa={emp.rut} vacia={empresaVacia} />}
      />
    </div>
  )
}
