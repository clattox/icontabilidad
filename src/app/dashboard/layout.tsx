import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { AlertTriangle } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import Navbar from '@/components/layout/Navbar'
import BarraGlobal from '@/components/indicadores/BarraGlobal'
import { perfilBloqueado, diasDesde } from '@/lib/utils'
import type { Perfil } from '@/types'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/auth/login')
  }

  // Cargar perfil del contador
  const { data: perfilData } = await supabase
    .from('perfiles')
    .select('*')
    .eq('id', user.id)
    .single()

  const perfil = perfilData as Perfil | null
  const bloqueado = perfil ? perfilBloqueado(perfil) : false

  return (
    <div className="min-h-screen bg-background print:bg-white">
      <div className="print:hidden">
        <Navbar perfil={perfil} />
        {bloqueado && perfil && (
          <div className="bg-warning/[0.08] border-b border-warning/25">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-start gap-2 text-sm text-warning">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>
                {!perfil.activo ? (
                  'Tu cuenta está desactivada: puedes ver y exportar tu información, pero no crear ni editar nada. Contacta a soporte para reactivarla.'
                ) : (
                  <>
                    Tu período de prueba venció. Puedes ver y exportar tu información, pero no crear ni editar,
                    hasta regularizar tu plan.
                    {perfil.trial_vence_el && (
                      <>
                        {' '}Si no regularizas, tu cuenta quedará elegible para eliminación en{' '}
                        {Math.max(0, 90 - diasDesde(perfil.trial_vence_el))} días.
                      </>
                    )}
                  </>
                )}
              </span>
            </div>
          </div>
        )}
        <Suspense fallback={null}>
          <BarraGlobal />
        </Suspense>
      </div>
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 print:max-w-none print:p-0">
        {children}
      </main>
    </div>
  )
}
