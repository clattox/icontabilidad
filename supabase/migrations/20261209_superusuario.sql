-- Etapa 3 del ciclo de vida de cuentas: acceso de superusuario.
--
-- El superusuario se identifica por su email (clattox@gmail.com, el correo
-- de Claudio/ClauNet), leído directamente del JWT de la sesión — no se
-- agrega ninguna columna ni rol especial para esto.
--
-- Esta función habilita que el superusuario pueda VER y ACTUALIZAR
-- (activo, plan, trial_vence_el, max_empresas) cualquier perfil desde el
-- panel de administración, usando consultas normales protegidas por RLS.
--
-- Las operaciones más sensibles (reset de contraseña, eliminación
-- definitiva de una cuenta) se hacen aparte, desde rutas del servidor que
-- usan la service role key de Supabase (que no pasa por RLS) y vuelven a
-- verificar el email del superusuario antes de ejecutar nada — ver
-- src/lib/admin-auth.ts.
--
-- No se agregan políticas de superusuario en otras tablas (empresas,
-- movimientos, etc.): el panel no necesita ver esos datos, solo perfiles.

create or replace function public.es_superusuario()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = 'clattox@gmail.com';
$$;

drop policy if exists perfiles_superusuario_select on public.perfiles;
create policy perfiles_superusuario_select on public.perfiles
  for select using (es_superusuario());

drop policy if exists perfiles_superusuario_update on public.perfiles;
create policy perfiles_superusuario_update on public.perfiles
  for update using (es_superusuario())
  with check (es_superusuario());
