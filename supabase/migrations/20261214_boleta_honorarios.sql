-- Nuevo tipo de documento "boleta_honorarios" en el Libro de Compras y Ventas.
-- El certificado de honorarios ahora se genera solo con este tipo (antes usaba "factura_exenta",
-- lo que mezclaba facturas de empresas y arriendos con honorarios).
-- Los documentos ya guardados como factura exenta NO se convierten solos: si alguno era
-- realmente una boleta de honorarios, hay que editarlo y cambiarle el tipo.
-- Ejecutar manualmente en Supabase SQL Editor.

-- Quita la restricción actual de tipo_doc sea cual sea su nombre y crea la nueva.
do $$
declare r record;
begin
  for r in
    select conname from pg_constraint
    where conrelid = 'public.documentos_cv'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%tipo_doc%'
  loop
    execute format('alter table public.documentos_cv drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.documentos_cv add constraint documentos_cv_tipo_doc_check check (tipo_doc in (
  'factura', 'factura_exenta', 'boleta', 'boleta_honorarios', 'nota_credito', 'nota_debito', 'otro'
));
