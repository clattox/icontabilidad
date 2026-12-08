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
        className="inline-flex items-center gap-1.5 text-sm text-gray-500
          hover:text-gray-900 transition-colors mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        {emp.razon_social}
      </Link>

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Caja Americano</h1>
          <p className="text-gray-500 text-sm mt-1">Período {periodoActivo.anio}</p>
        </div>

        {periodos && periodos.length > 1 && (
          <div className="flex gap-2">
            {(periodos as Periodo[]).map((p) => (
              <Link
                key={p.id}
                href={`/dashboard/empresa/${id}/caja?periodo=${p.anio}`}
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

      <CajaAmericano
        empresaId={id}
        periodoId={periodoActivo.id}
        cuentas={(cuentas as PlanCuenta[]) ?? []}
        movimientos={movimientos ?? []}
        empresaNombre={emp.razon_social}
        anio={periodoActivo.anio}
      />
    </div>
  )
}
