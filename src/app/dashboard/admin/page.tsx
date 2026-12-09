import { requireSuperusuario } from '@/lib/admin-auth'
import { createAdminClient } from '@/lib/supabase/admin'
import AdminPanel from '@/components/admin/AdminPanel'
import type { Perfil } from '@/types'

export default async function AdminPage() {
  await requireSuperusuario()
  const admin = createAdminClient()

  const [{ data: perfiles }, { data: empresas }] = await Promise.all([
    admin.from('perfiles').select('*').order('created_at', { ascending: false }),
    admin.from('empresas').select('contador_id'),
  ])

  const empresasPorContador: Record<string, number> = {}
  for (const e of empresas ?? []) {
    empresasPorContador[e.contador_id] = (empresasPorContador[e.contador_id] ?? 0) + 1
  }

  return (
    <div>
      <h1 className="text-display font-semibold text-ink mb-1">Superusuario</h1>
      <p className="text-muted text-sm mb-8">
        Gestión de cuentas de contadores — {perfiles?.length ?? 0} cuenta(s)
      </p>
      <AdminPanel perfiles={(perfiles as Perfil[]) ?? []} empresasPorContador={empresasPorContador} />
    </div>
  )
}
