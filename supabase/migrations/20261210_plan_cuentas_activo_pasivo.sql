-- Plan de cuentas por defecto con ACTIVO y PASIVO separados, además de las cuentas de resultado.
-- Son las cuentas que usa la contabilización automática del Libro de Compras y Ventas.
-- Actualiza el trigger (empresas nuevas) y hace backfill (empresas existentes), sin duplicar.
-- Ejecutar manualmente en Supabase SQL Editor.

CREATE OR REPLACE FUNCTION public.crear_plan_cuentas_default()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.plan_cuentas (empresa_id, codigo, nombre, tipo, naturaleza) VALUES
    -- Activo
    (NEW.id, '110', 'Caja', 'activo', NULL),
    (NEW.id, '111', 'Banco', 'activo', NULL),
    (NEW.id, '112', 'Clientes', 'activo', NULL),
    (NEW.id, '113', 'IVA Crédito Fiscal', 'activo', NULL),
    -- Pasivo
    (NEW.id, '301', 'Proveedores', 'pasivo', NULL),
    (NEW.id, '302', 'IVA Débito Fiscal', 'pasivo', NULL),
    -- Resultado
    (NEW.id, '101', 'Ventas', 'resultado', 'ingreso'),
    (NEW.id, '102', 'Otros Ingresos', 'resultado', 'ingreso'),
    (NEW.id, '201', 'Sueldos y Remuneraciones', 'resultado', 'gasto'),
    (NEW.id, '202', 'Arriendo', 'resultado', 'gasto'),
    (NEW.id, '203', 'Servicios Básicos', 'resultado', 'gasto'),
    (NEW.id, '204', 'Combustible y Movilización', 'resultado', 'gasto'),
    (NEW.id, '205', 'Mercaderías y Materiales', 'resultado', 'gasto'),
    (NEW.id, '206', 'Honorarios Profesionales', 'resultado', 'gasto'),
    (NEW.id, '207', 'Impuestos y Contribuciones', 'resultado', 'gasto'),
    (NEW.id, '208', 'Mantención y Reparaciones', 'resultado', 'gasto'),
    (NEW.id, '209', 'Gastos Generales', 'resultado', 'gasto');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Backfill: agrega las cuentas de activo/pasivo a empresas existentes.
-- No se agrega si ya existe una cuenta con ese código o con ese nombre y tipo.
INSERT INTO public.plan_cuentas (empresa_id, codigo, nombre, tipo)
SELECT e.id, v.codigo, v.nombre, v.tipo
FROM public.empresas e
CROSS JOIN (VALUES
  ('110', 'Caja', 'activo'),
  ('111', 'Banco', 'activo'),
  ('112', 'Clientes', 'activo'),
  ('113', 'IVA Crédito Fiscal', 'activo'),
  ('301', 'Proveedores', 'pasivo'),
  ('302', 'IVA Débito Fiscal', 'pasivo')
) AS v(codigo, nombre, tipo)
WHERE NOT EXISTS (
  SELECT 1 FROM public.plan_cuentas pc
  WHERE pc.empresa_id = e.id
    AND (pc.codigo = v.codigo OR (pc.tipo = v.tipo AND lower(pc.nombre) = lower(v.nombre)))
);
