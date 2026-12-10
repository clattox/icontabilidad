import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { requireSuperusuario } from '@/lib/admin-auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { obtenerIndicadores } from '@/lib/indicadores'
import ParametrosPanel, { type FilaLog } from '@/components/admin/ParametrosPanel'
import type { FilaParametro } from '@/lib/parametros'

export default async function ParametrosPage() {
  await requireSuperusuario()
  const admin = createAdminClient()

  const [{ data: filas }, { data: log }, indicadores, { data: historialIndicadores }] = await Promise.all([
    admin.from('parametros_tributarios').select('codigo, valor, vigente_desde, nota, updated_at'),
    admin
      .from('parametros_log')
      .select('id, codigo, valor_anterior, valor_nuevo, vigente_desde, nota, cambiado_at')
      .order('cambiado_at', { ascending: false })
      .limit(30),
    obtenerIndicadores(),
    admin
      .from('indicadores')
      .select('codigo, fecha, valor, manual, fuente')
      .order('fecha', { ascending: false })
      .limit(16),
  ])

  return (
    <div>
      <Link
        href="/dashboard/admin"
        className="inline-flex items-center gap-2 rounded-control border border-brand bg-brand px-5 py-2.5
          text-base font-semibold text-white shadow-sm hover:bg-brand-hover hover:shadow transition mb-6
          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
      >
        <ArrowLeft className="w-5 h-5" />
        Volver a Superusuario
      </Link>
      <h1 className="text-display font-semibold text-ink mb-1">Parámetros tributarios</h1>
      <p className="text-muted text-sm mb-8">
        Valores que usa la app para calcular. Un cambio aplica a lo que se ingrese o calcule desde ese
        momento; los documentos ya guardados no se recalculan.
      </p>
      <ParametrosPanel
        filas={(filas as FilaParametro[]) ?? []}
        log={(log as FilaLog[]) ?? []}
        indicadores={indicadores}
        errorIndicadores={indicadores.error ?? null}
        historialIndicadores={
          (historialIndicadores as { codigo: string; fecha: string; valor: number | string; manual: boolean; fuente: string | null }[]) ?? []
        }
      />
    </div>
  )
}
