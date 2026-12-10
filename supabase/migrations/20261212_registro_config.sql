-- Interruptor de registro: abrir/cerrar altas de cuentas y tope de cuentas en prueba.
--
-- Se aplica en la base de datos (trigger BEFORE INSERT sobre auth.users), no solo
-- en la pantalla, para que no se pueda saltar llamando a Supabase Auth directo.
--
--  - registro_config tiene UNA sola fila (id = true).
--  - abierto = false  -> nadie puede crear cuenta nueva.
--  - max_cuentas_prueba (null = sin tope): si la cantidad de perfiles en plan
--    'trial' ya alcanzó ese número, no se aceptan cuentas nuevas. Cuentan todas
--    las cuentas en 'trial' (incluidas las vencidas) hasta que el superusuario
--    las pase a otro plan o las elimine.
--  - El tope es "blando": dos registros simultáneos justo en el límite podrían
--    pasarse por una cuenta.
--  - Ojo: mientras el registro esté cerrado o sin cupos, tampoco se pueden crear
--    usuarios a mano (invitaciones desde el dashboard de Supabase o auth.admin).
--    Para eso, abre el registro o sube el tope temporalmente.
--  - Por defecto (abierto, sin tope) esta migración no cambia el comportamiento.
--
-- La tabla no tiene políticas RLS a propósito: solo el servidor (service role)
-- la lee y escribe, desde rutas protegidas del superusuario.
-- Ejecutar manualmente en Supabase SQL Editor.

create table if not exists public.registro_config (
  id boolean primary key default true check (id),
  abierto boolean not null default true,
  max_cuentas_prueba integer check (max_cuentas_prueba is null or max_cuentas_prueba >= 0),
  mensaje text check (mensaje is null or char_length(mensaje) <= 200),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

insert into public.registro_config (id) values (true) on conflict (id) do nothing;

alter table public.registro_config enable row level security;

create or replace function public.verificar_registro_abierto()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cfg public.registro_config%rowtype;
  en_prueba integer;
begin
  select * into cfg from public.registro_config where id;
  if not found then
    return new;
  end if;

  if not cfg.abierto then
    raise exception 'REGISTRO_CERRADO: el registro de cuentas nuevas está cerrado';
  end if;

  if cfg.max_cuentas_prueba is not null then
    select count(*) into en_prueba from public.perfiles where plan = 'trial';
    if en_prueba >= cfg.max_cuentas_prueba then
      raise exception 'REGISTRO_SIN_CUPOS: se alcanzó el máximo de cuentas en prueba';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists antes_de_registrar_usuario on auth.users;
create trigger antes_de_registrar_usuario
  before insert on auth.users
  for each row execute function public.verificar_registro_abierto();
