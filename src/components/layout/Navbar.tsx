'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Calculator, LogOut, Building2, ChevronDown } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { Perfil } from '@/types'

const PLAN_LABEL: Record<string, string> = {
  free: 'Gratuito',
  basico: 'Básico',
  pro: 'Pro',
}

const PLAN_COLOR: Record<string, string> = {
  free: 'bg-gray-100 text-gray-600',
  basico: 'bg-blue-100 text-blue-700',
  pro: 'bg-purple-100 text-purple-700',
}

export default function Navbar({ perfil }: { perfil: Perfil | null }) {
  const router = useRouter()

  async function handleLogout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/auth/login')
    router.refresh()
  }

  return (
    <nav className="bg-white border-b border-gray-200 sticky top-0 z-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <Calculator className="w-4.5 h-4.5 text-white" />
            </div>
            <span className="font-bold text-gray-900">Conta ClauNet</span>
          </Link>

          {/* Nav links */}
          <div className="hidden sm:flex items-center gap-1">
            <Link
              href="/dashboard"
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm
                text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors"
            >
              <Building2 className="w-4 h-4" />
              Mis Empresas
            </Link>
          </div>

          {/* Usuario */}
          <div className="flex items-center gap-3">
            {perfil && (
              <div className="hidden sm:flex items-center gap-2">
                <span
                  className={`text-xs font-medium px-2 py-0.5 rounded-full
                    ${PLAN_COLOR[perfil.plan] ?? PLAN_COLOR.free}`}
                >
                  {PLAN_LABEL[perfil.plan] ?? perfil.plan}
                </span>
                <span className="text-sm text-gray-700 font-medium">
                  {perfil.nombre.split(' ')[0]}
                </span>
              </div>
            )}
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm
                text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors"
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
