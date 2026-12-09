import { NextResponse } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ADMIN_EMAIL } from '@/lib/admin-email'

export { ADMIN_EMAIL }

/**
 * Para Server Components del panel de administración: si quien entra no es
 * el superusuario, redirige a /dashboard sin dar más detalles.
 */
export async function requireSuperusuario() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || user.email?.toLowerCase() !== ADMIN_EMAIL) {
    redirect('/dashboard')
  }
  return user
}

/**
 * Para Route Handlers del panel de administración: misma verificación, pero
 * devuelve una respuesta 403 en vez de redirigir (redirect() no es
 * apropiado dentro de un Route Handler llamado vía fetch desde el cliente).
 */
export async function requireSuperusuarioApi() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || user.email?.toLowerCase() !== ADMIN_EMAIL) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: 'No autorizado' }, { status: 403 }),
    }
  }
  return { ok: true as const, user }
}
