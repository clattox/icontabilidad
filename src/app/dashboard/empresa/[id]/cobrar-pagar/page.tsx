import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import CobrarPagar from '@/components/cobrar-pagar/CobrarPagar'
import type { DocumentoCV, Empresa, PagoCV, Periodo } from '@/types'

export default async function CobrarPagarPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ periodo?: string }>
}) {
  const { id } = await params
  const { periodo } = await searchParams
  const supabase = await createClient()

  const { data: empresa } = await supabase.from('empresas').select('*').eq('id', id).single()
  if (!empresa) notFound()

  const anioBuscado = periodo ? Number(periodo) : new Date().getFullYear()
  const { data: periodos } = await supabase
    .from('periodos')
    .select('*')
    .eq('empresa_id', id)
    .order('anio', { ascending: false })

  const periodoActivo =
    (periodos as Periodo[] | null)?.find((p) => p.anio === anioBuscado) ?? (periodos as Periodo[] | null)?.[0]
  if (!periodoActivo) notFound()

  const { data: documentos } = await supabase
    .from('documentos_cv')
    .select('*')
    .eq('periodo_id', periodoActivo.id)
    .eq('forma_pago', 'credito')
    .neq('tipo_doc', 'nota_credito')
    .order('fecha', { ascending: true })

  const docs = (documentos as DocumentoCV[]) ?? []
  const { data: pagos } = docs.length
    ? await supabase.from('pagos_cv').select('*').in('documento_id', docs.map((d) => d.id))
    : { data: [] as PagoCV[] }

  const emp = empresa as Empresa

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

      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-display font-semibold text-ink">Cuentas por cobrar y por pagar</h1>
          <p className="text-muted text-sm mt-1">
            Facturas a crédito del Libro de Compras y Ventas · Período {periodoActivo.anio}
          </p>
        </div>
        {periodos && periodos.length > 1 && (
          <div className="flex gap-2">
            {(periodos as Periodo[]).map((p) => (
              <Link
                key={p.id}
                href={`/dashboard/empresa/${id}/cobrar-pagar?periodo=${p.anio}`}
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

      <CobrarPagar documentos={docs} pagos={(pagos as PagoCV[]) ?? []} anio={periodoActivo.anio} />
    </div>
  )
}
