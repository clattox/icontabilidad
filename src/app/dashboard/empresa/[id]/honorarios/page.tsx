import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import CertificadoHonorarios from '@/components/honorarios/CertificadoHonorarios'
import type { Empresa, Periodo, DocumentoCV } from '@/types'

export default async function HonorariosPage({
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

  const { data: periodos } = await supabase
    .from('periodos')
    .select('*')
    .eq('empresa_id', id)
    .order('anio', { ascending: false })

  const periodosArr = (periodos as Periodo[]) ?? []
  const periodoIdAAnio = new Map(periodosArr.map((p) => [p.id, p.anio]))

  const { data: documentos } = await supabase
    .from('documentos_cv')
    .select('*')
    .eq('empresa_id', id)
    .eq('tipo', 'compra')
    .eq('tipo_doc', 'boleta_honorarios')

  const documentosConAnio = ((documentos as DocumentoCV[]) ?? [])
    .map((d) => ({ ...d, anio: periodoIdAAnio.get(d.periodo_id) ?? 0 }))
    .filter((d) => d.anio > 0)

  const emp = empresa as Empresa

  return (
    <div>
      <Link
        href={`/dashboard/empresa/${id}`}
        className="inline-flex items-center gap-2 rounded-control border border-border bg-surface px-3 py-1.5
          text-sm font-medium text-ink shadow-sm hover:bg-background hover:shadow transition mb-6 print:hidden
          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver a {emp.razon_social}
      </Link>

      <div className="mb-6 print:hidden">
        <h1 className="text-display font-semibold text-ink">Certificado de Honorarios</h1>
        <p className="text-muted text-sm mt-1">
          Genera un certificado de honorarios pagados a partir de las boletas de honorarios registradas en el Libro de Compras y Ventas
        </p>
      </div>

      <CertificadoHonorarios empresa={emp} documentos={documentosConAnio} periodos={periodosArr} />
    </div>
  )
}
