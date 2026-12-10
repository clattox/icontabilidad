-- Ingreso mínimo mensual como parámetro editable (se muestra en la barra de indicadores).
-- Ninguna API de indicadores lo entrega: se ingresa a mano desde el panel de parámetros
-- cuando cambie la ley. Fuente: Dirección del Trabajo (dt.gob.cl), tramo mayores de 18 y
-- hasta 65 años, vigente desde el 1 de mayo de 2026 (Ley N° 21.830).
-- Opcional: sin esta fila la app usa el valor de respaldo del código (el mismo).
-- Ejecutar manualmente en Supabase SQL Editor.

-- La columna era numeric(10,4) (máx. 999.999): no cabían montos en pesos como 1.478.539.
alter table public.parametros_tributarios alter column valor type numeric(14,4);
alter table public.parametros_log alter column valor_anterior type numeric(14,4);
alter table public.parametros_log alter column valor_nuevo type numeric(14,4);

insert into public.parametros_tributarios (codigo, valor, vigente_desde, nota) values
  ('ingreso_minimo', 553553, '2026-05-01', 'Tramo mayores de 18 y hasta 65 años. Fuente: Dirección del Trabajo (Ley N° 21.830)')
on conflict (codigo) do nothing;

-- Asignación familiar y maternal (trabajadores dependientes), vigente desde el 1 de mayo de 2026
-- (Ley N° 21.830). Fuente: Dirección del Trabajo / Suseso. Referencia: aún no se usa en liquidaciones.
insert into public.parametros_tributarios (codigo, valor, vigente_desde, nota) values
  ('asigfam_tope_1', 649039, '2026-05-01', 'Tramo 1: ingreso hasta este monto'),
  ('asigfam_monto_1', 22601, '2026-05-01', 'Monto por carga, tramo 1'),
  ('asigfam_tope_2', 947990, '2026-05-01', 'Tramo 2: ingreso hasta este monto'),
  ('asigfam_monto_2', 13870, '2026-05-01', 'Monto por carga, tramo 2'),
  ('asigfam_tope_3', 1478539, '2026-05-01', 'Tramo 3: ingreso hasta este monto; sobre él no hay derecho'),
  ('asigfam_monto_3', 4382, '2026-05-01', 'Monto por carga, tramo 3')
on conflict (codigo) do nothing;
