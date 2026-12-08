-- Módulo de Remuneraciones básicas: empleados y liquidaciones de sueldo.
--
-- El cálculo de liquidaciones en iContabilidad es informativo y simplificado:
-- las tasas previsionales (AFP, salud, seguro de cesantía) son editables por
-- el usuario, y el impuesto único se ingresa manualmente (por ejemplo, desde
-- el simulador de Previred) en vez de calcularse con tablas que cambian cada
-- mes según la UTM. No reemplaza un sistema de remuneraciones certificado
-- ante la Dirección del Trabajo ni el cálculo oficial de Previred.

CREATE TABLE IF NOT EXISTS public.empleados (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  rut text NOT NULL,
  nombre text NOT NULL,
  cargo text,
  sueldo_base numeric NOT NULL DEFAULT 0,
  afp text,
  salud text,
  fecha_ingreso date,
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS empleados_empresa_idx ON public.empleados (empresa_id, activo);

ALTER TABLE public.empleados ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS empleados_propios ON public.empleados;
CREATE POLICY empleados_propios ON public.empleados
  FOR ALL
  USING (empresa_id IN (SELECT id FROM public.empresas WHERE contador_id = auth.uid()))
  WITH CHECK (empresa_id IN (SELECT id FROM public.empresas WHERE contador_id = auth.uid()));

CREATE TABLE IF NOT EXISTS public.liquidaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  empleado_id uuid NOT NULL REFERENCES public.empleados(id) ON DELETE CASCADE,
  periodo_id uuid NOT NULL REFERENCES public.periodos(id) ON DELETE CASCADE,
  mes int NOT NULL CHECK (mes BETWEEN 1 AND 12),
  sueldo_base numeric NOT NULL DEFAULT 0,
  gratificacion numeric NOT NULL DEFAULT 0,
  horas_extra numeric NOT NULL DEFAULT 0,
  bonos numeric NOT NULL DEFAULT 0,
  bonos_no_imponibles numeric NOT NULL DEFAULT 0,
  total_haberes numeric NOT NULL DEFAULT 0,
  porcentaje_afp numeric NOT NULL DEFAULT 0,
  monto_afp numeric NOT NULL DEFAULT 0,
  porcentaje_salud numeric NOT NULL DEFAULT 0,
  monto_salud numeric NOT NULL DEFAULT 0,
  porcentaje_cesantia numeric NOT NULL DEFAULT 0,
  monto_cesantia numeric NOT NULL DEFAULT 0,
  impuesto_unico numeric NOT NULL DEFAULT 0,
  otros_descuentos numeric NOT NULL DEFAULT 0,
  total_descuentos numeric NOT NULL DEFAULT 0,
  liquido_a_pago numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empleado_id, periodo_id, mes)
);

CREATE INDEX IF NOT EXISTS liquidaciones_periodo_idx ON public.liquidaciones (periodo_id, mes);

ALTER TABLE public.liquidaciones ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS liquidaciones_propias ON public.liquidaciones;
CREATE POLICY liquidaciones_propias ON public.liquidaciones
  FOR ALL
  USING (empresa_id IN (SELECT id FROM public.empresas WHERE contador_id = auth.uid()))
  WITH CHECK (empresa_id IN (SELECT id FROM public.empresas WHERE contador_id = auth.uid()));
