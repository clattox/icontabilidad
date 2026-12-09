-- Vincula cada asiento generado desde el Libro de Compras y Ventas con su documento.
-- Al borrar un documento, sus movimientos (asiento) se borran solos.
-- Ejecutar manualmente en Supabase SQL Editor.

alter table public.movimientos
  add column if not exists documento_cv_id uuid
  references public.documentos_cv(id) on delete cascade;

create index if not exists movimientos_documento_cv_id_idx
  on public.movimientos (documento_cv_id)
  where documento_cv_id is not null;
