-- Cuentas por cobrar y por pagar: pagos de documentos del Libro CV que se registraron "a crédito".
-- Cada pago genera su asiento (movimientos.pago_cv_id); si se borra el pago, su asiento se borra solo.
-- Ejecutar manualmente en Supabase SQL Editor.

create table if not exists public.pagos_cv (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  documento_id uuid not null references public.documentos_cv(id) on delete cascade,
  fecha date not null,
  monto numeric(14,0) not null check (monto > 0),
  medio text not null check (medio in ('efectivo', 'transferencia', 'tarjeta')),
  created_at timestamptz not null default now()
);

create index if not exists pagos_cv_documento_idx on public.pagos_cv (documento_id);
create index if not exists pagos_cv_empresa_idx on public.pagos_cv (empresa_id);

alter table public.pagos_cv enable row level security;

drop policy if exists pagos_cv_select on public.pagos_cv;
drop policy if exists pagos_cv_insert on public.pagos_cv;
drop policy if exists pagos_cv_update on public.pagos_cv;
drop policy if exists pagos_cv_delete on public.pagos_cv;

create policy pagos_cv_select on public.pagos_cv
  for select using (empresa_id in (select id from public.empresas where contador_id = auth.uid()));
create policy pagos_cv_insert on public.pagos_cv
  for insert with check (
    empresa_id in (select id from public.empresas where contador_id = auth.uid())
    and not perfil_bloqueado(auth.uid())
  );
create policy pagos_cv_update on public.pagos_cv
  for update using (empresa_id in (select id from public.empresas where contador_id = auth.uid()))
  with check (
    empresa_id in (select id from public.empresas where contador_id = auth.uid())
    and not perfil_bloqueado(auth.uid())
  );
create policy pagos_cv_delete on public.pagos_cv
  for delete using (empresa_id in (select id from public.empresas where contador_id = auth.uid()));

-- Vínculo del asiento de cada pago
alter table public.movimientos
  add column if not exists pago_cv_id uuid references public.pagos_cv(id) on delete cascade;

create index if not exists movimientos_pago_cv_id_idx
  on public.movimientos (pago_cv_id)
  where pago_cv_id is not null;
