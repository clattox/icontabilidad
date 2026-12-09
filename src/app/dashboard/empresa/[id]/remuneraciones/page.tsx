import { createClient } from '@/lib/supabase/server'
import { cargarParametros } from '@/lib/parametros'
import { obtenerIndicadores } from '@/lib/indicadores'
import { formatCLP } from '@/lib/utils'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import RemuneracionesManager from '@/components/remuneraciones/RemuneracionesManager'
import type { Empresa, Periodo, Empleado, Liquidacion, Asistencia } from '@/types'

function formatUF(n: number): string {
  return `$${new Intl.NumberFormat('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`
}

function fechaCorta(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}-${m}-${y}`
}

export default async function RemuneracionesPage({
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

  const [{ data: empleados }, { data: liquidaciones }, { data: asistencias }] = await Promise.all([
    supabase.from('empleados').select('*').eq('empresa_id', id).eq('activo', true).order('nombre'),
    supabase.from('liquidaciones').select('*').eq('periodo_id', periodoActivo.id),
    supabase
      .from('asistencias')
      .select('*')
      .eq('empresa_id', id)
      .gte('fecha', `${periodoActivo.anio}-01-01`)
      .lte('fecha', `${periodoActivo.anio}-12-31`),
  ])

  const emp = empresa as Empresa
  const [parametros, indicadores] = await Promise.all([cargarParametros(supabase), obtenerIndicadores()])
  const hoy = new Date()
  const mesInicial = periodoActivo.anio === hoy.getFullYear() ? hoy.getMonth() + 1 : 1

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

      <div className="flex items-center justify-between mb-6 print:hidden">
        <div>
          <h1 className="text-display font-semibold text-ink">Remuneraciones</h1>
          <p className="text-muted text-sm mt-1">
            Trabajadores y liquidaciones de sueldo · Período {periodoActivo.anio}
          </p>
        </div>

        {periodos && periodos.length > 1 && (
          <div className="flex gap-2">
            {(periodos as Periodo[]).map((p) => (
              <Link
                key={p.id}
                href={`/dashboard/empresa/${id}/remuneraciones?periodo=${p.anio}`}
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

      {(indicadores.uf || indicadores.utm) && (
        <p className="text-sm text-muted mb-4 print:hidden">
          {indicadores.uf && (
            <>UF {formatUF(indicadores.uf.valor)} ({fechaCorta(indicadores.uf.fecha)})</>
          )}
          {indicadores.uf && indicadores.utm && ' · '}
          {indicadores.utm && (
            <>UTM {formatCLP(indicadores.utm.valor)} ({fechaCorta(indicadores.utm.fecha)})</>
          )}
          {indicadores.error && ' — valores guardados, no se pudo actualizar'}
        </p>
      )}

      <RemuneracionesManager
        empresaId={id}
        empresaNombre={emp.razon_social}
        periodoId={periodoActivo.id}
        anio={periodoActivo.anio}
        empleados={(empleados as Empleado[]) ?? []}
        liquidaciones={(liquidaciones as Liquidacion[]) ?? []}
        asistencias={(asistencias as Asistencia[]) ?? []}
        mesInicial={mesInicial}
        tasas={{ afp: parametros.afp, salud: parametros.salud, cesantia: parametros.cesantia }}
      />
    </div>
  )
}
