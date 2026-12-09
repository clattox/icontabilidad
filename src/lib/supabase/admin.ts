import { createClient as createSupabaseClient } from '@supabase/supabase-js'

/**
 * Cliente de Supabase con la secret key del proyecto (la que Vercel ya
 * carga automáticamente como SUPABASE_SECRET_KEY vía la integración con
 * Supabase): ignora RLS por completo y puede administrar usuarios de auth
 * (auth.admin.*).
 *
 * SOLO para uso server-side (Server Components y Route Handlers), y SOLO
 * después de verificar con requireSuperusuario()/requireSuperusuarioApi()
 * (ver src/lib/admin-auth.ts) que quien llama es el superusuario. Nunca
 * importar este archivo desde un componente 'use client', ni exponer
 * SUPABASE_SECRET_KEY con el prefijo NEXT_PUBLIC_.
 */
export function createAdminClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}
