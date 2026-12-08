import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Building2, FileText, BookOpen, BarChart2, Upload, ScrollText, Table2, Receipt, Calculator } from 'lucide-react'
import { MESES } from '@/lib/utils'
import type { Empresa } from '@/types'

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
  const anioActual = new Date().getFullYear()

  // Obtener períodos disponibles
  const { data: periodos } = await supabase
    .from('periodos')
    .select('*')
    .eq('empresa_id', id)
    .order('anio', { ascending: false })

  return (
    <div>
      {/* Breadcrumb */}
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1.5 text-sm text-gray-500
          hover:text-gray-900 transition-colors mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Mis Empresas
      </Link>

      {/* Header empresa */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6 mb-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 bg-blue-50 rounded-xl flex items-center justify-center shrink-0">
            <Building2 className="w-6 h-6 text-blue-600" />
          </div>
          <div className="flex-1">
            <h1 className="text-xl font-bold text-gray-900">{emp.razon_social}</h1>
            <p className="text-gray-500 text-sm">
              RUT {emp.rut}
              {emp.giro && <> · {emp.giro}</>}
              {emp.ciudad && <> · {emp.ciudad}</>}
            </p>
          </div>
          <Link
            href={`/dashboard/empresa/${id}/cuentas`}
            className="text-sm text-blue-600 hover:text-blue-700 font-medium whitespace-nowrap"
          >
            Plan de Cuentas →
          </Link>
        </div>
      </div>

      {/* Accesos rápidos */}
      <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
        <Link
          href={`/dashboard/empresa/${id}/libro-cv`}
          className="bg-white border border-gray-200 rounded-xl p-5 hover:border-blue-300
            hover:shadow-sm transition-all"
        >
          <Receipt className="w-6 h-6 text-rose-500 mb-3" />
          <h3 className="font-semibold text-gray-900 text-sm">Libro Compras y Ventas</h3>
          <p className="text-gray-400 text-xs mt-1">Facturas y boletas</p>
        </Link>
        <Link
          href={`/dashboard/empresa/${id}/f29`}
          className="bg-white border border-gray-200 rounded-xl p-5 hover:border-blue-300
            hover:shadow-sm transition-all"
        >
          <Calculator className="w-6 h-6 text-cyan-500 mb-3" />
          <h3 className="font-semibold text-gray-900 text-sm">Propuesta F29</h3>
          <p className="text-gray-400 text-xs mt-1">Cálculo de IVA mensual</p>
        </Link>
        <Link
          href={`/dashboard/empresa/${id}/caja`}
          className="bg-white border border-gray-200 rounded-xl p-5 hover:border-blue-300
            hover:shadow-sm transition-all"
        >
          <FileText className="w-6 h-6 text-blue-500 mb-3" />
          <h3 className="font-semibold text-gray-900 text-sm">Caja Americano</h3>
          <p className="text-gray-400 text-xs mt-1">Ver movimientos</p>
        </Link>
        <Link
          href={`/dashboard/empresa/${id}/mayor`}
          className="bg-white border border-gray-200 rounded-xl p-5 hover:border-blue-300
            hover:shadow-sm transition-all"
        >
          <BookOpen className="w-6 h-6 text-green-500 mb-3" />
          <h3 className="font-semibold text-gray-900 text-sm">Libro Mayor</h3>
          <p className="text-gray-400 text-xs mt-1">Ver por cuenta</p>
        </Link>
        <Link
          href={`/dashboard/empresa/${id}/diario`}
          className="bg-white border border-gray-200 rounded-xl p-5 hover:border-blue-300
            hover:shadow-sm transition-all"
        >
          <ScrollText className="w-6 h-6 text-indigo-500 mb-3" />
          <h3 className="font-semibold text-gray-900 text-sm">Libro Diario</h3>
          <p className="text-gray-400 text-xs mt-1">Orden cronológico</p>
        </Link>
        <Link
          href={`/dashboard/empresa/${id}/balance`}
          className="bg-white border border-gray-200 rounded-xl p-5 hover:border-blue-300
            hover:shadow-sm transition-all"
        >
          <BarChart2 className="w-6 h-6 text-purple-500 mb-3" />
          <h3 className="font-semibold text-gray-900 text-sm">Balance General</h3>
          <p className="text-gray-400 text-xs mt-1">Estado de resultados</p>
        </Link>
        <Link
          href={`/dashboard/empresa/${id}/importar`}
          className="bg-white border border-gray-200 rounded-xl p-5 hover:border-blue-300
            hover:shadow-sm transition-all"
        >
          <Upload className="w-6 h-6 text-amber-500 mb-3" />
          <h3 className="font-semibold text-gray-900 text-sm">Importar Excel</h3>
          <p className="text-gray-400 text-xs mt-1">Cargar planilla existente</p>
        </Link>
        <Link
          href={`/dashboard/empresa/${id}/resumen`}
          className="bg-white border border-gray-200 rounded-xl p-5 hover:border-blue-300
            hover:shadow-sm transition-all"
        >
          <Table2 className="w-6 h-6 text-teal-500 mb-3" />
          <h3 className="font-semibold text-gray-900 text-sm">Resumen Mensual</h3>
          <p className="text-gray-400 text-xs mt-1">12 meses por cuenta</p>
        </Link>
      </div>

      {/* Períodos */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-900 mb-4">Períodos contables</h2>
        {!periodos || periodos.length === 0 ? (
          <p className="text-gray-400 text-sm">No hay períodos registrados.</p>
        ) : (
          <div className="space-y-2">
            {periodos.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between py-3 px-4
                  bg-gray-50 rounded-lg"
              >
                <div>
                  <span className="font-medium text-gray-900">{p.anio}</span>
                  {p.anio === anioActual && (
                    <span className="ml-2 text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                      Año en curso
                    </span>
                  )}
                  {p.cerrado && (
                    <span className="ml-2 text-xs bg-gray-200 text-gray-600 px-2 py-0.5 rounded-full">
                      Cerrado
                    </span>
                  )}
                </div>
                <span className="text-xs text-gray-400">12 meses</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
