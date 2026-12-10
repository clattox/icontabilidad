import Link from 'next/link'
import { requireSuperusuario } from '@/lib/admin-auth'
import { createAdminClient } from '@/lib/supabase/admin'
import AdminPanel from '@/components/admin/AdminPanel'
import RegistroPanel from '@/components/admin/RegistroPanel'
import { leerEstadoRegistro } from '@/lib/registro'
import type { Perfil } from '@/types'

export default async function AdminPage() {
  await requireSuperusuario()
  const admin = createAdminClient()

  const [{ data: perfiles }, { data: empresas }] = await Promise.all([
    admin.from('perfiles').select('*').order('created_at', { ascending: false }),
    admin.from('empresas').select('contador_id'),
  ])

  const registro = await leerEstadoRegistro(admin)
  // ¿existe la tabla? (si no, leerEstadoRegistro devuelve el estado por defecto sin fecha)
  const { error: errTabla } = await admin.from('registro_config').select('id', { head: true, count: 'exact' })

  const empresasPorContador: Record<string, number> = {}
  for (const e of empresas ?? []) {
    empresasPorContador[e.contador_id] = (empresasPorContador[e.contador_id] ?? 0) + 1
  }

  return (
    <div>
      <h1 className="text-display font-semibold text-ink mb-1">Superusuario</h1>
      <p className="text-muted text-sm mb-4">
        Gestión de cuentas de contadores — {perfiles?.length ?? 0} cuenta(s)
      </p>
      <Link
        href="/dashboard/admin/parametros"
        className="inline-flex items-center gap-2 rounded-control border border-border bg-surface px-3 py-1.5 mb-8
          text-sm font-medium text-ink shadow-sm hover:bg-background hover:shadow transition
          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
      >
        Parámetros tributarios y UF/UTM
      </Link>
      <RegistroPanel
        disponible={!errTabla}
        abierto={registro.abierto}
        maxCuentasPrueba={registro.maxCuentasPrueba}
        mensaje={registro.mensaje ?? ''}
        enPrueba={registro.enPrueba}
        puedeRegistrarse={registro.puedeRegistrarse}
      />
      <AdminPanel perfiles={(perfiles as Perfil[]) ?? []} empresasPorContador={empresasPorContador} />
    </div>
  )
}
