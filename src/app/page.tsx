import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import Landing from '@/components/landing/Landing'

export const metadata: Metadata = {
  title: 'iContabilidad — Contabilidad ordenada para microempresas chilenas',
  description:
    'Libro de Compras y Ventas con importación desde el SII, propuesta de F29, remuneraciones y más. Prueba 30 días gratis.',
}

export default async function Home() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (user) redirect('/dashboard')

  return <Landing />
}
