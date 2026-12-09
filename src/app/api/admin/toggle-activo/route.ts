import { NextResponse } from 'next/server'
import { requireSuperusuarioApi } from '@/lib/admin-auth'
import { createAdminClient } from '@/lib/supabase/admin'

export async function POST(request: Request) {
  const auth = await requireSuperusuarioApi()
  if (!auth.ok) return auth.response

  const { perfilId, activo } = await request.json()
  if (typeof perfilId !== 'string' || typeof activo !== 'boolean') {
    return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { error } = await admin.from('perfiles').update({ activo }).eq('id', perfilId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
