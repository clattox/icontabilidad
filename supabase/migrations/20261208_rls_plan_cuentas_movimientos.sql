-- RLS: aislar plan_cuentas y movimientos por contador (vía empresa)
-- Idempotente: DROP POLICY IF EXISTS + CREATE, no depende de que exista
-- una política previa con un nombre exacto.

ALTER TABLE public.plan_cuentas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movimientos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS plan_cuentas_propias ON public.plan_cuentas;
CREATE POLICY plan_cuentas_propias ON public.plan_cuentas
  FOR ALL
  USING (empresa_id IN (SELECT id FROM public.empresas WHERE contador_id = auth.uid()))
  WITH CHECK (empresa_id IN (SELECT id FROM public.empresas WHERE contador_id = auth.uid()));

DROP POLICY IF EXISTS movimientos_propios ON public.movimientos;
CREATE POLICY movimientos_propios ON public.movimientos
  FOR ALL
  USING (empresa_id IN (SELECT id FROM public.empresas WHERE contador_id = auth.uid()))
  WITH CHECK (empresa_id IN (SELECT id FROM public.empresas WHERE contador_id = auth.uid()));
