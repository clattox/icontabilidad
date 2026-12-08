-- Plan de cuentas estándar para Caja Americano
-- Se precarga automáticamente al crear una empresa nueva (trigger)
-- y se hace backfill para empresas existentes que no lo tengan.

CREATE OR REPLACE FUNCTION public.crear_plan_cuentas_default()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.plan_cuentas (empresa_id, codigo, nombre, tipo) VALUES
    (NEW.id, '101', 'Ventas', 'resultado'),
    (NEW.id, '102', 'Otros Ingresos', 'resultado'),
    (NEW.id, '201', 'Sueldos y Remuneraciones', 'resultado'),
    (NEW.id, '202', 'Arriendo', 'resultado'),
    (NEW.id, '203', 'Servicios Básicos', 'resultado'),
    (NEW.id, '204', 'Combustible y Movilización', 'resultado'),
    (NEW.id, '205', 'Mercaderías y Materiales', 'resultado'),
    (NEW.id, '206', 'Honorarios Profesionales', 'resultado'),
    (NEW.id, '207', 'Impuestos y Contribuciones', 'resultado'),
    (NEW.id, '208', 'Mantención y Reparaciones', 'resultado'),
    (NEW.id, '209', 'Gastos Generales', 'resultado');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_empresa_created
  AFTER INSERT ON public.empresas
  FOR EACH ROW EXECUTE FUNCTION public.crear_plan_cuentas_default();

-- Backfill: agregar el set estándar a empresas que ya existían
-- (ej. la empresa de prueba creada antes de este trigger)
INSERT INTO public.plan_cuentas (empresa_id, codigo, nombre, tipo)
SELECT e.id, v.codigo, v.nombre, 'resultado'
FROM public.empresas e
CROSS JOIN (VALUES
  ('101', 'Ventas'),
  ('102', 'Otros Ingresos'),
  ('201', 'Sueldos y Remuneraciones'),
  ('202', 'Arriendo'),
  ('203', 'Servicios Básicos'),
  ('204', 'Combustible y Movilización'),
  ('205', 'Mercaderías y Materiales'),
  ('206', 'Honorarios Profesionales'),
  ('207', 'Impuestos y Contribuciones'),
  ('208', 'Mantención y Reparaciones'),
  ('209', 'Gastos Generales')
) AS v(codigo, nombre)
WHERE NOT EXISTS (
  SELECT 1 FROM public.plan_cuentas pc
  WHERE pc.empresa_id = e.id AND pc.codigo = v.codigo
);
