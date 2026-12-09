-- Registro de meses cuyo F29 ya fue declarado (control interno de iContabilidad, no declara nada en el SII).
-- Guarda los valores calculados al momento de marcar, como respaldo de lo declarado.
-- "Reabrir mes" = borrar la fila.
-- Ejecutar manualmente en Supabase SQL Editor.

create table if not exists public.f29_declarados (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  periodo_id uuid not null references public.periodos(id) on delete cascade,
  mes int not null check (mes between 1 and 12),
  declarado_at timestamptz not null default now(),
  base_imponible numeric(14,0) not null default 0,
  debito_fiscal numeric(14,0) not null default 0,
  credito_fiscal numeric(14,0) not null default 0,
  remanente_anterior numeric(14,0) not null default 0,
  iva_a_pagar numeric(14,0) not null default 0,
  remanente_nuevo numeric(14,0) not null default 0,
  ppm_tasa numeric(5,3),
  ppm_monto numeric(14,0) not null default 0,
  unique (periodo_id, mes)
);

alter table public.f29_declarados enable row level security;

drop policy if exists f29_declarados_select on public.f29_declarados;
drop policy if exists f29_declarados_insert on public.f29_declarados;
drop policy if exists f29_declarados_delete on public.f29_declarados;

create policy f29_declarados_select on public.f29_declarados
  for select using (empresa_id in (select id from public.empresas where contador_id = auth.uid()));
create policy f29_declarados_insert on public.f29_declarados
  for insert with check (
    empresa_id in (select id from public.empresas where contador_id = auth.uid())
    and not perfil_bloqueado(auth.uid())
  );
create policy f29_declarados_delete on public.f29_declarados
  for delete using (empresa_id in (select id from public.empresas where contador_id = auth.uid()));
