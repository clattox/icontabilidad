-- Parámetros tributarios editables por el superusuario + valores de UF/UTM.
-- Los parámetros reemplazan valores que antes estaban fijos en el código (tasa de IVA,
-- día de corte del F29, tasas previsionales por defecto). Si la tabla no existe o un
-- valor falta, la app usa los valores de respaldo del código, así que correr esta
-- migración no cambia el comportamiento actual.
-- Los cambios NO recalculan documentos ya guardados: solo afectan lo que se ingrese después.
-- Ejecutar manualmente en Supabase SQL Editor.

create table if not exists public.parametros_tributarios (
  codigo text primary key,
  valor numeric(10,4) not null,
  vigente_desde date,           -- informativo: desde cuándo rige según la norma
  nota text,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create table if not exists public.parametros_log (
  id uuid primary key default gen_random_uuid(),
  codigo text not null,
  valor_anterior numeric(10,4),
  valor_nuevo numeric(10,4) not null,
  vigente_desde date,
  nota text,
  cambiado_at timestamptz not null default now(),
  cambiado_por uuid
);

create table if not exists public.indicadores (
  codigo text not null check (codigo in ('uf', 'utm', 'dolar', 'euro')),
  fecha date not null,
  valor numeric(14,2) not null check (valor > 0),
  manual boolean not null default false,  -- true = ingresado a mano por el superusuario
  fuente text,                            -- findic.cl, mindicador.cl o Manual
  updated_at timestamptz not null default now(),
  primary key (codigo, fecha)
);

alter table public.parametros_tributarios enable row level security;
alter table public.parametros_log enable row level security;
alter table public.indicadores enable row level security;

drop policy if exists parametros_tributarios_select on public.parametros_tributarios;
drop policy if exists indicadores_select on public.indicadores;

-- Lectura para cualquier usuario autenticado. Escritura: solo con la secret key
-- (rutas del superusuario), que ignora RLS. parametros_log no tiene políticas:
-- solo el servidor puede leerla o escribirla.
create policy parametros_tributarios_select on public.parametros_tributarios
  for select to authenticated using (true);
create policy indicadores_select on public.indicadores
  for select to authenticated using (true);

insert into public.parametros_tributarios (codigo, valor, nota) values
  ('iva_tasa', 19, 'Valor inicial (el que usaba la app)'),
  ('f29_dia_corte', 12, 'Valor inicial (el que usaba la app)'),
  ('afp_tasa', 11.44, 'Valor inicial: 10% + comisión promedio referencial'),
  ('salud_tasa', 7, 'Valor inicial: mínimo legal'),
  ('cesantia_tasa', 0.6, 'Valor inicial: trabajador, contrato indefinido')
on conflict (codigo) do nothing;

-- Si ya habías corrido la versión anterior de esta migración (solo UF y UTM), ejecuta además esto:
alter table public.indicadores add column if not exists fuente text;
alter table public.indicadores drop constraint if exists indicadores_codigo_check;
alter table public.indicadores add constraint indicadores_codigo_check check (codigo in ('uf', 'utm', 'dolar', 'euro'));
