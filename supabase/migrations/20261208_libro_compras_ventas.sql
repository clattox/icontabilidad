-- Libro de Compras y Ventas: registra documentos tributarios (facturas, boletas,
-- notas de crédito/débito) separados de los movimientos de caja, para poder
-- calcular el IVA (débito/crédito fiscal) y armar una propuesta de F29.
--
-- Esto es contabilidad informativa dentro de iContabilidad: no reemplaza el
-- Registro de Compras y Ventas que se declara en sii.cl.

CREATE TABLE IF NOT EXISTS public.documentos_cv (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  periodo_id uuid NOT NULL REFERENCES public.periodos(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('compra', 'venta')),
  tipo_doc text NOT NULL DEFAULT 'factura' CHECK (tipo_doc IN (
    'factura', 'factura_exenta', 'boleta', 'nota_credito', 'nota_debito', 'otro'
  )),
  fecha date NOT NULL,
  mes int NOT NULL CHECK (mes BETWEEN 1 AND 12),
  folio text,
  rut_contraparte text,
  razon_social_contraparte text,
  neto numeric NOT NULL DEFAULT 0,
  exento numeric NOT NULL DEFAULT 0,
  iva numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS documentos_cv_periodo_idx
  ON public.documentos_cv (periodo_id, tipo, mes);

ALTER TABLE public.documentos_cv ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS documentos_cv_propios ON public.documentos_cv;
CREATE POLICY documentos_cv_propios ON public.documentos_cv
  FOR ALL
  USING (empresa_id IN (SELECT id FROM public.empresas WHERE contador_id = auth.uid()))
  WITH CHECK (empresa_id IN (SELECT id FROM public.empresas WHERE contador_id = auth.uid()));
