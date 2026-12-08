import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import PlanCuentasManager from '@/components/cuentas/PlanCuentasManager'
import type { Empresa, PlanCuenta } from '@/types'

export default async function PlanCuentasPage({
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

  const { data: cuentas } = await supabase
    .from('plan_cuentas')
    .select('*')
    .eq('empresa_id', id)
    .order('codigo')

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

      <div className="mb-6">
        <h1 className="text-xl font-bold text-gray-900">Plan de Cuentas</h1>
        <p className="text-gray-500 text-sm mt-1">
          Crea cuentas de Activo y Pasivo para poder armar el Balance General clásico
        </p>
      </div>

      <PlanCuentasManager empresaId={id} cuentas={(cuentas as PlanCuenta[]) ?? []} />
    </div>
  )
}
