'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { LogOut, Building2, ChevronDown, ShieldCheck, Lock } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { ADMIN_EMAIL } from '@/lib/admin-email'
import type { Perfil } from '@/types'

const PLAN_LABEL: Record<string, string> = {
  trial: 'Prueba',
  free: 'Gratuito',
  basico: 'Básico',
  pro: 'Pro',
}

export default function Navbar({ perfil }: { perfil: Perfil | null }) {
  const router = useRouter()
  const pathname = usePathname()
  const enEmpresas = pathname === '/dashboard' || pathname.startsWith('/dashboard/empresa')
  const enAdmin = pathname.startsWith('/dashboard/admin')
  const enSeguridad = pathname.startsWith('/dashboard/perfil')
  const clsActivo = 'bg-brand/[0.08] text-brand font-medium'
  const clsInactivo = 'text-muted hover:text-ink hover:bg-background active:bg-border/40'

  async function handleLogout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/auth/login')
    router.refresh()
  }

  return (
    <nav className="bg-surface border-b border-border sticky top-0 z-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <Image src="/nubi.png" alt="" width={48} height={32} className="h-8 w-auto" />
            <span className="font-semibold text-ink tracking-tight">iContabilidad</span>
          </Link>

          {/* Nav links */}
          <div className="hidden sm:flex items-center gap-1">
            <Link
              href="/dashboard"
              aria-current={enEmpresas ? 'page' : undefined}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-control text-sm transition-colors ${enEmpresas ? clsActivo : clsInactivo}
                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]`}
            >
              <Building2 className="w-4 h-4" />
              Mis Empresas
            </Link>
            {perfil?.email.toLowerCase() === ADMIN_EMAIL && (
              <Link
                href="/dashboard/admin"
                aria-current={enAdmin ? 'page' : undefined}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-control text-sm transition-colors ${enAdmin ? clsActivo : clsInactivo}
                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]`}
              >
                <ShieldCheck className="w-4 h-4" />
                Superusuario
              </Link>
            )}
          </div>

          {/* Usuario */}
          <div className="flex items-center gap-3">
            {perfil && (
              <div className="hidden sm:flex items-center gap-2.5">
                <span className="text-xs font-medium px-2 py-0.5 rounded-pill bg-background text-muted border border-border">
                  {PLAN_LABEL[perfil.plan] ?? perfil.plan}
                </span>
                <span className="text-sm text-ink font-medium">
                  {perfil.nombre.split(' ')[0]}
                </span>
              </div>
            )}
            <Link
              href="/dashboard/perfil/seguridad"
              aria-current={enSeguridad ? 'page' : undefined}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-control text-sm transition-colors ${enSeguridad ? clsActivo : clsInactivo}
                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]`}
              title="Seguridad (verificación en dos pasos)"
              aria-label="Seguridad"
            >
              <Lock className="w-4 h-4" />
              <span className="hidden sm:inline">Seguridad</span>
            </Link>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-2 rounded-control text-sm
                text-muted hover:text-danger hover:bg-danger/[0.06] active:bg-danger/[0.1] transition-colors
                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
              title="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>
      </div>
    </nav>
  )
}
