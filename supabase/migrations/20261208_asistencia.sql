-- Registro simple de asistencia (entrada/salida por día), para llevar las
-- horas trabajadas y poder calcular horas extra a partir de datos reales en
-- vez de ingresarlas a ciegas en la liquidación de sueldo.
--
-- Es informativo: no reemplaza el "registro de asistencia" formal que exige
-- la ley para control de jornada, ni calcula por sí solo el valor de la hora
-- extra (eso depende del sueldo y de la jornada pactada en el contrato).

ALTER TABLE public.empleados
  ADD COLUMN IF NOT EXISTS horas_jornada_diaria numeric;

CREATE TABLE IF NOT EXISTS public.asistencias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  empleado_id uuid NOT NULL REFERENCES public.empleados(id) ON DELETE CASCADE,
  fecha date NOT NULL,
  hora_entrada text,
  hora_salida text,
  horas_trabajadas numeric NOT NULL DEFAULT 0,
  horas_extra numeric NOT NULL DEFAULT 0,
  notas text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empleado_id, fecha)
);

CREATE INDEX IF NOT EXISTS asistencias_empleado_idx ON public.asistencias (empleado_id, fecha);

ALTER TABLE public.asistencias ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS asistencias_propias ON public.asistencias;
CREATE POLICY asistencias_propias ON public.asistencias
  FOR ALL
  USING (empresa_id IN (SELECT id FROM public.empresas WHERE contador_id = auth.uid()))
  WITH CHECK (empresa_id IN (SELECT id FROM public.empresas WHERE contador_id = auth.uid()));
