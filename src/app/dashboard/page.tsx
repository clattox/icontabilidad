import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { Building2, Plus, ChevronRight, Lock } from 'lucide-react'
import type { Empresa, Perfil } from '@/types'

const PLAN_MAX: Record<string, number> = { free: 2, basico: 10, pro: 999 }

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const [{ data: perfil }, { data: empresas }] = await Promise.all([
    supabase.from('perfiles').select('*').eq('id', user!.id).single(),
    supabase.from('empresas').select('*').eq('activa', true).order('razon_social'),
  ])

  const maxEmpresas = (perfil as Perfil)?.max_empresas ?? 2
  const puedeAgregar = (empresas?.length ?? 0) < maxEmpresas

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Mis Empresas</h1>
          <p className="text-gray-500 text-sm mt-1">
            {empresas?.length ?? 0} de {maxEmpresas} empresas en tu plan
          </p>
        </div>

        {puedeAgregar ? (
          <Link
            href="/dashboard/empresas/nueva"
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700
              text-white px-4 py-2.5 rounded-lg text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            Nueva Empresa
          </Link>
        ) : (
          <button
            disabled
            className="flex items-center gap-2 bg-gray-100 text-gray-400
              px-4 py-2.5 rounded-lg text-sm font-medium cursor-not-allowed"
            title="Límite de empresas alcanzado — upgrade para agregar más"
          >
            <Lock className="w-4 h-4" />
            Límite alcanzado
          </button>
        )}
      </div>

      {/* Lista de empresas */}
      {!empresas || empresas.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-gray-200">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-blue-50 rounded-2xl mb-4">
            <Building2 className="w-7 h-7 text-blue-500" />
          </div>
          <h3 className="text-lg font-semibold text-gray-900 mb-2">
            Aún no tienes empresas
          </h3>
          <p className="text-gray-500 text-sm mb-6 max-w-xs mx-auto">
            Agrega la primera empresa o cliente para comenzar a registrar su contabilidad
          </p>
          <Link
            href="/dashboard/empresas/nueva"
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700
              text-white px-5 py-2.5 rounded-lg text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            Agregar empresa
          </Link>
        </div>
      ) : (
        <div className="grid gap-3">
          {empresas.map((empresa: Empresa) => (
            <Link
              key={empresa.id}
              href={`/dashboard/empresa/${empresa.id}`}
              className="flex items-center justify-between bg-white border border-gray-200
                rounded-xl px-5 py-4 hover:border-blue-300 hover:shadow-sm transition-all group"
            >
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center
                  group-hover:bg-blue-100 transition-colors">
                  <Building2 className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <p className="font-semibold text-gray-900">{empresa.razon_social}</p>
                  <p className="text-sm text-gray-500">
                    RUT {empresa.rut}
                    {empresa.giro && ` · ${empresa.giro}`}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-gray-400 group-hover:text-blue-600 transition-colors" />
            </Link>
          ))}
        </div>
      )}

      {/* Banner upgrade si está al límite */}
      {!puedeAgregar && (
        <div className="mt-6 bg-blue-50 border border-blue-200 rounded-xl p-5 flex items-center justify-between">
          <div>
            <p className="font-medium text-blue-900 text-sm">
              Alcanzaste el límite de tu plan
            </p>
            <p className="text-blue-700 text-sm mt-0.5">
              Actualiza a <strong>Básico</strong> o <strong>Pro</strong> para agregar más empresas
            </p>
          </div>
          <button className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap">
            Ver planes
          </button>
        </div>
      )}
    </div>
  )
}
