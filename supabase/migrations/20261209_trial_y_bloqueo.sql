-- Etapa 1 del ciclo de vida de cuentas (trial -> bloqueo -> eliminación manual):
-- modelo de datos + aplicación real del bloqueo a nivel de RLS.
--
-- Flujo acordado:
--  - Un contador nuevo parte en plan 'trial': 3 empresas, 30 días.
--  - Si al día 30 no se pasó a un plan pagado (pago manual, confirmado por el
--    superusuario), la cuenta queda BLOQUEADA: puede seguir entrando y viendo/
--    exportando su información, pero no puede crear ni editar nada.
--  - Si pasan 90 días más sin regularizar (120 días desde el inicio del
--    trial), la cuenta queda elegible para eliminación, pero la eliminación
--    SIEMPRE es manual, vía el panel de superusuario (Etapa 3, aún no
--    construido) — nunca automática.
--  - `perfiles.activo` (ya existía, pero nunca se chequeaba en ningún lado)
--    pasa a ser el "interruptor" manual del superusuario: si está en false,
--    aplica el mismo bloqueo (no crear/editar) sin importar el plan.
--
-- Esta migración:
--  1. Agrega `trial_vence_el` a perfiles (fecha en que vence el trial).
--  2. Amplía el check de `plan` para incluir 'trial'.
--  3. Actualiza el trigger de creación de perfil para que los contadores
--     nuevos partan en plan='trial', max_empresas=3, trial_vence_el=hoy+30.
--  4. Crea la función perfil_bloqueado(uuid), que es true si el perfil está
--     desactivado (activo=false) o si su trial venció sin haber cambiado de
--     plan.
--  5. Reescribe las políticas RLS de empresas, periodos, plan_cuentas,
--     movimientos, documentos_cv, empleados, liquidaciones y asistencias:
--     separa SELECT/DELETE (sin cambios, solo por dueño) de INSERT/UPDATE
--     (que además exigen que el perfil no esté bloqueado).
--
-- Los perfiles ya existentes (creados antes de este cambio) tienen
-- plan='free' y trial_vence_el=null, por lo que perfil_bloqueado() da false
-- para ellos — no se bloquea retroactivamente a nadie.
--
-- Ejecutar manualmente en Supabase SQL Editor.

-- 1 y 2: columna y check de plan
alter table perfiles
  add column if not exists trial_vence_el date;

alter table perfiles drop constraint if exists perfiles_plan_check;
alter table perfiles add constraint perfiles_plan_check
  check (plan in ('trial', 'free', 'basico', 'pro'));

comment on column perfiles.trial_vence_el is
  'Fecha en que vence el período de prueba (solo aplica si plan=trial). Null para perfiles que no están en trial.';

-- 3: trigger de creación de perfil
create or replace function public.crear_perfil_usuario()
returns trigger as $$
begin
  insert into public.perfiles (id, nombre, email, plan, max_empresas, trial_vence_el)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'nombre', split_part(new.email, '@', 1)),
    new.email,
    'trial',
    3,
    current_date + interval '30 days'
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

-- 4: función de bloqueo
create or replace function public.perfil_bloqueado(p_contador_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from perfiles
    where id = p_contador_id
      and (
        activo = false
        or (plan = 'trial' and trial_vence_el is not null and trial_vence_el < current_date)
      )
  );
$$;

-- 5: políticas RLS — separar SELECT/DELETE (sin cambios) de INSERT/UPDATE
-- (bloqueadas si perfil_bloqueado). Mismo patrón repetido por tabla.

-- empresas (ownership directo por contador_id)
drop policy if exists empresas_propias on public.empresas;
drop policy if exists empresas_select on public.empresas;
drop policy if exists empresas_insert on public.empresas;
drop policy if exists empresas_update on public.empresas;
drop policy if exists empresas_delete on public.empresas;

create policy empresas_select on public.empresas
  for select using (contador_id = auth.uid());
create policy empresas_insert on public.empresas
  for insert with check (contador_id = auth.uid() and not perfil_bloqueado(auth.uid()));
create policy empresas_update on public.empresas
  for update using (contador_id = auth.uid())
  with check (contador_id = auth.uid() and not perfil_bloqueado(auth.uid()));
create policy empresas_delete on public.empresas
  for delete using (contador_id = auth.uid());

-- periodos (ownership vía empresa_id)
drop policy if exists periodos_propios on public.periodos;
drop policy if exists periodos_select on public.periodos;
drop policy if exists periodos_insert on public.periodos;
drop policy if exists periodos_update on public.periodos;
drop policy if exists periodos_delete on public.periodos;

create policy periodos_select on public.periodos
  for select using (empresa_id in (select id from public.empresas where contador_id = auth.uid()));
create policy periodos_insert on public.periodos
  for insert with check (
    empresa_id in (select id from public.empresas where contador_id = auth.uid())
    and not perfil_bloqueado(auth.uid())
  );
create policy periodos_update on public.periodos
  for update using (empresa_id in (select id from public.empresas where contador_id = auth.uid()))
  with check (
    empresa_id in (select id from public.empresas where contador_id = auth.uid())
    and not perfil_bloqueado(auth.uid())
  );
create policy periodos_delete on public.periodos
  for delete using (empresa_id in (select id from public.empresas where contador_id = auth.uid()));

-- plan_cuentas
drop policy if exists plan_cuentas_propias on public.plan_cuentas;
drop policy if exists plan_cuentas_select on public.plan_cuentas;
drop policy if exists plan_cuentas_insert on public.plan_cuentas;
drop policy if exists plan_cuentas_update on public.plan_cuentas;
drop policy if exists plan_cuentas_delete on public.plan_cuentas;

create policy plan_cuentas_select on public.plan_cuentas
  for select using (empresa_id in (select id from public.empresas where contador_id = auth.uid()));
create policy plan_cuentas_insert on public.plan_cuentas
  for insert with check (
    empresa_id in (select id from public.empresas where contador_id = auth.uid())
    and not perfil_bloqueado(auth.uid())
  );
create policy plan_cuentas_update on public.plan_cuentas
  for update using (empresa_id in (select id from public.empresas where contador_id = auth.uid()))
  with check (
    empresa_id in (select id from public.empresas where contador_id = auth.uid())
    and not perfil_bloqueado(auth.uid())
  );
create policy plan_cuentas_delete on public.plan_cuentas
  for delete using (empresa_id in (select id from public.empresas where contador_id = auth.uid()));

-- movimientos
drop policy if exists movimientos_propios on public.movimientos;
drop policy if exists movimientos_select on public.movimientos;
drop policy if exists movimientos_insert on public.movimientos;
drop policy if exists movimientos_update on public.movimientos;
drop policy if exists movimientos_delete on public.movimientos;

create policy movimientos_select on public.movimientos
  for select using (empresa_id in (select id from public.empresas where contador_id = auth.uid()));
create policy movimientos_insert on public.movimientos
  for insert with check (
    empresa_id in (select id from public.empresas where contador_id = auth.uid())
    and not perfil_bloqueado(auth.uid())
  );
create policy movimientos_update on public.movimientos
  for update using (empresa_id in (select id from public.empresas where contador_id = auth.uid()))
  with check (
    empresa_id in (select id from public.empresas where contador_id = auth.uid())
    and not perfil_bloqueado(auth.uid())
  );
create policy movimientos_delete on public.movimientos
  for delete using (empresa_id in (select id from public.empresas where contador_id = auth.uid()));

-- documentos_cv
drop policy if exists documentos_cv_propios on public.documentos_cv;
drop policy if exists documentos_cv_select on public.documentos_cv;
drop policy if exists documentos_cv_insert on public.documentos_cv;
drop policy if exists documentos_cv_update on public.documentos_cv;
drop policy if exists documentos_cv_delete on public.documentos_cv;

create policy documentos_cv_select on public.documentos_cv
  for select using (empresa_id in (select id from public.empresas where contador_id = auth.uid()));
create policy documentos_cv_insert on public.documentos_cv
  for insert with check (
    empresa_id in (select id from public.empresas where contador_id = auth.uid())
    and not perfil_bloqueado(auth.uid())
  );
create policy documentos_cv_update on public.documentos_cv
  for update using (empresa_id in (select id from public.empresas where contador_id = auth.uid()))
  with check (
    empresa_id in (select id from public.empresas where contador_id = auth.uid())
    and not perfil_bloqueado(auth.uid())
  );
create policy documentos_cv_delete on public.documentos_cv
  for delete using (empresa_id in (select id from public.empresas where contador_id = auth.uid()));

-- empleados
drop policy if exists empleados_propios on public.empleados;
drop policy if exists empleados_select on public.empleados;
drop policy if exists empleados_insert on public.empleados;
drop policy if exists empleados_update on public.empleados;
drop policy if exists empleados_delete on public.empleados;

create policy empleados_select on public.empleados
  for select using (empresa_id in (select id from public.empresas where contador_id = auth.uid()));
create policy empleados_insert on public.empleados
  for insert with check (
    empresa_id in (select id from public.empresas where contador_id = auth.uid())
    and not perfil_bloqueado(auth.uid())
  );
create policy empleados_update on public.empleados
  for update using (empresa_id in (select id from public.empresas where contador_id = auth.uid()))
  with check (
    empresa_id in (select id from public.empresas where contador_id = auth.uid())
    and not perfil_bloqueado(auth.uid())
  );
create policy empleados_delete on public.empleados
  for delete using (empresa_id in (select id from public.empresas where contador_id = auth.uid()));

-- liquidaciones (tiene su propia columna empresa_id)
drop policy if exists liquidaciones_propias on public.liquidaciones;
drop policy if exists liquidaciones_select on public.liquidaciones;
drop policy if exists liquidaciones_insert on public.liquidaciones;
drop policy if exists liquidaciones_update on public.liquidaciones;
drop policy if exists liquidaciones_delete on public.liquidaciones;

create policy liquidaciones_select on public.liquidaciones
  for select using (empresa_id in (select id from public.empresas where contador_id = auth.uid()));
create policy liquidaciones_insert on public.liquidaciones
  for insert with check (
    empresa_id in (select id from public.empresas where contador_id = auth.uid())
    and not perfil_bloqueado(auth.uid())
  );
create policy liquidaciones_update on public.liquidaciones
  for update using (empresa_id in (select id from public.empresas where contador_id = auth.uid()))
  with check (
    empresa_id in (select id from public.empresas where contador_id = auth.uid())
    and not perfil_bloqueado(auth.uid())
  );
create policy liquidaciones_delete on public.liquidaciones
  for delete using (empresa_id in (select id from public.empresas where contador_id = auth.uid()));

-- asistencias (tiene su propia columna empresa_id)
drop policy if exists asistencias_propias on public.asistencias;
drop policy if exists asistencias_select on public.asistencias;
drop policy if exists asistencias_insert on public.asistencias;
drop policy if exists asistencias_update on public.asistencias;
drop policy if exists asistencias_delete on public.asistencias;

create policy asistencias_select on public.asistencias
  for select using (empresa_id in (select id from public.empresas where contador_id = auth.uid()));
create policy asistencias_insert on public.asistencias
  for insert with check (
    empresa_id in (select id from public.empresas where contador_id = auth.uid())
    and not perfil_bloqueado(auth.uid())
  );
create policy asistencias_update on public.asistencias
  for update using (empresa_id in (select id from public.empresas where contador_id = auth.uid()))
  with check (
    empresa_id in (select id from public.empresas where contador_id = auth.uid())
    and not perfil_bloqueado(auth.uid())
  );
create policy asistencias_delete on public.asistencias
  for delete using (empresa_id in (select id from public.empresas where contador_id = auth.uid()));
