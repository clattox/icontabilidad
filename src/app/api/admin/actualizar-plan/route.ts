import { NextResponse } from 'next/server'
import { requireSuperusuarioApi } from '@/lib/admin-auth'
import { createAdminClient } from '@/lib/supabase/admin'

const PLANES_VALIDOS = ['trial', 'free', 'basico', 'pro']

export async function POST(request: Request) {
  const auth = await requireSuperusuarioApi()
  if (!auth.ok) return auth.response

  const { perfilId, plan, trial_vence_el, max_empresas } = await request.json()
  if (
    typeof perfilId !== 'string' ||
    !PLANES_VALIDOS.includes(plan) ||
    (trial_vence_el !== null && typeof trial_vence_el !== 'string') ||
    typeof max_empresas !== 'number' ||
    max_empresas < 1
  ) {
    return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { error } = await admin
    .from('perfiles')
    .update({ plan, trial_vence_el, max_empresas })
    .eq('id', perfilId)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
