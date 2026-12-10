import { createClient } from '@/lib/supabase/server'
import { cargarParametros } from '@/lib/parametros'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, ExternalLink, Upload } from 'lucide-react'
import LibroComprasVentas from '@/components/libro-cv/LibroComprasVentas'
import type { Empresa, Periodo, DocumentoCV, PlanCuenta } from '@/types'

export default async function LibroCVPage({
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

  const { data: documentos } = await supabase
    .from('documentos_cv')
    .select('*')
    .eq('periodo_id', periodoActivo.id)

  const { data: declarados } = await supabase
    .from('f29_declarados')
    .select('mes')
    .eq('periodo_id', periodoActivo.id)

  const { data: cuentas } = await supabase
    .from('plan_cuentas')
    .select('*')
    .eq('empresa_id', id)
    .order('codigo')

  const emp = empresa as Empresa
  const hoy = new Date()
  const mesInicial = periodoActivo.anio === hoy.getFullYear() ? hoy.getMonth() + 1 : 1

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

      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-display font-semibold text-ink">Libro de Compras y Ventas</h1>
          <p className="text-muted text-sm mt-1">
            Registro de facturas, boletas y notas para calcular el IVA · Período {periodoActivo.anio}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {periodos && periodos.length > 1 && (
            <div className="flex gap-1.5">
              {(periodos as Periodo[]).map((p) => (
                <Link
                  key={p.id}
                  href={`/dashboard/empresa/${id}/libro-cv?periodo=${p.anio}`}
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
          <Link
            href={`/dashboard/empresa/${id}/libro-cv/importar?periodo=${periodoActivo.anio}&tipo=compras`}
            className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-1.5 text-sm font-medium text-ink
              hover:bg-background active:bg-border/30 transition-colors
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          >
            <Upload className="h-3.5 w-3.5" />
            Importar compras del SII
          </Link>
          <Link
            href={`/dashboard/empresa/${id}/libro-cv/importar?periodo=${periodoActivo.anio}&tipo=ventas`}
            className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-1.5 text-sm font-medium text-ink
              hover:bg-background active:bg-border/30 transition-colors
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          >
            <Upload className="h-3.5 w-3.5" />
            Importar ventas del SII
          </Link>
          <a
            href="https://www.sii.cl"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-control border border-sii border-b-2 border-b-sii-acento bg-sii px-3 py-1.5 text-sm font-medium text-white
              hover:bg-sii-hover transition-colors
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Ir al SII
            <span className="sr-only"> (se abre en una pestaña nueva)</span>
          </a>
        </div>
      </div>

      <LibroComprasVentas
        empresaId={id}
        periodoId={periodoActivo.id}
        anio={periodoActivo.anio}
        documentos={(documentos as DocumentoCV[]) ?? []}
        cuentas={(cuentas as PlanCuenta[] | null) ?? []}
        mesInicial={mesInicial}
        mesesDeclarados={(declarados ?? []).map((d: { mes: number }) => d.mes)}
        tasaIva={(await cargarParametros(supabase)).ivaTasa}
      />
    </div>
  )
}
