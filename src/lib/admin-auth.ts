import { NextResponse } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ADMIN_EMAIL } from '@/lib/admin-email'

export { ADMIN_EMAIL }

/** Ruta a la que se manda a verificar el código de 2FA antes de entrar al panel. */
const RUTA_VERIFICAR_2FA = '/dashboard/perfil/verificar-2fa'

/**
 * true si la cuenta tiene un factor TOTP verificado pero la sesión actual
 * todavía no completó el segundo paso (currentLevel sigue en aal1). Si el
 * superusuario nunca activó 2FA, esto da false y no se le exige nada — ver
 * /dashboard/perfil/seguridad para activarlo.
 */
async function requiere2faPendiente(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  return !!data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2'
}

/**
 * Para Server Components del panel de administración: si quien entra no es
 * el superusuario, redirige a /dashboard sin dar más detalles. Si además
 * tiene 2FA activado pero no lo ha verificado en esta sesión, lo manda
 * primero a verificar el código.
 */
export async function requireSuperusuario() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || user.email?.toLowerCase() !== ADMIN_EMAIL) {
    redirect('/dashboard')
  }
  if (await requiere2faPendiente(supabase)) {
    redirect(`${RUTA_VERIFICAR_2FA}?next=/dashboard/admin`)
  }
  return user
}

/**
 * Para Route Handlers del panel de administración: misma verificación, pero
 * devuelve una respuesta 403 en vez de redirigir (redirect() no es
 * apropiado dentro de un Route Handler llamado vía fetch desde el cliente).
 * Cuando falta completar el 2FA, marca requiere2fa: true para que el
 * cliente mande al usuario a verificar el código.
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
  if (await requiere2faPendiente(supabase)) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: 'Verificación en dos pasos requerida', requiere2fa: true },
        { status: 403 }
      ),
    }
  }
  return { ok: true as const, user }
}
