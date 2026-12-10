-- Ingreso mínimo mensual como parámetro editable (se muestra en la barra de indicadores).
-- Ninguna API de indicadores lo entrega: se ingresa a mano desde el panel de parámetros
-- cuando cambie la ley. Fuente: Dirección del Trabajo (dt.gob.cl), tramo mayores de 18 y
-- hasta 65 años, vigente desde el 1 de mayo de 2026 (Ley N° 21.830).
-- Opcional: sin esta fila la app usa el valor de respaldo del código (el mismo).
-- Ejecutar manualmente en Supabase SQL Editor.

insert into public.parametros_tributarios (codigo, valor, vigente_desde, nota) values
  ('ingreso_minimo', 553553, '2026-05-01', 'Tramo mayores de 18 y hasta 65 años. Fuente: Dirección del Trabajo (Ley N° 21.830)')
on conflict (codigo) do nothing;
