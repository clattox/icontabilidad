-- Retención de las boletas de honorarios. En esos documentos: exento = monto bruto,
-- iva = 0, retencion = retención, total = líquido (lo que se paga a la persona).
-- Ejecutar manualmente en Supabase SQL Editor (después de 20261214_boleta_honorarios.sql).
alter table public.documentos_cv add column if not exists retencion numeric not null default 0;
