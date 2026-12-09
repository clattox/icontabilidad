-- Cada documento del Libro de Compras y Ventas puede indicar la cuenta del plan
-- de cuentas a la que corresponde y su forma de pago. Ambas columnas son
-- opcionales en la base de datos para que los documentos ya cargados sigan
-- siendo válidos; la importación desde el Libro CV las pide al contador.

ALTER TABLE public.documentos_cv
  ADD COLUMN IF NOT EXISTS cuenta_id uuid REFERENCES public.plan_cuentas(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS forma_pago text;

ALTER TABLE public.documentos_cv
  DROP CONSTRAINT IF EXISTS documentos_cv_forma_pago_check;
ALTER TABLE public.documentos_cv
  ADD CONSTRAINT documentos_cv_forma_pago_check
  CHECK (forma_pago IS NULL OR forma_pago IN ('efectivo', 'transferencia', 'tarjeta', 'credito'));
