import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import CajaAmericano from '@/components/caja/CajaAmericano'
import type { Empresa, Periodo, PlanCuenta } from '@/types'

export default async function CajaAmericanoPage({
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

  const { data: declarados } = await supabase
    .from('f29_declarados')
    .select('mes')
    .eq('periodo_id', periodoActivo.id)

  const [{ data: cuentas }, { data: movimientos }] = await Promise.all([
    supabase
      .from('plan_cuentas')
      .select('*')
      .eq('empresa_id', id)
      .eq('activa', true)
      .order('codigo'),
    supabase
      .from('movimientos')
      .select('*, plan_cuentas(nombre, codigo)')
      .eq('periodo_id', periodoActivo.id)
      .order('fecha', { ascending: true }),
  ])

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

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-display font-semibold text-ink">Caja Americano</h1>
          <p className="text-muted text-sm mt-1">Período {periodoActivo.anio}</p>
        </div>

        {periodos && periodos.length > 1 && (
          <div className="flex gap-2">
            {(periodos as Periodo[]).map((p) => (
              <Link
                key={p.id}
                href={`/dashboard/empresa/${id}/caja?periodo=${p.anio}`}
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

      <CajaAmericano
        empresaId={id}
        periodoId={periodoActivo.id}
        cuentas={(cuentas as PlanCuenta[]) ?? []}
        movimientos={movimientos ?? []}
        empresaNombre={emp.razon_social}
        anio={periodoActivo.anio}
        mesesDeclarados={(declarados ?? []).map((d: { mes: number }) => d.mes)}
      />
    </div>
  )
}
