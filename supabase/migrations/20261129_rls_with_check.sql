-- Fix RLS: agregar WITH CHECK a políticas INSERT que lo tenían en NULL
-- Ejecutado manualmente en Supabase SQL Editor el 2026-11-29

ALTER POLICY empresas_propias ON empresas
  USING (auth.uid() = contador_id)
  WITH CHECK (auth.uid() = contador_id);

ALTER POLICY perfil_propio ON perfiles
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

ALTER POLICY periodos_propios ON periodos
  USING (
    empresa_id IN (
      SELECT id FROM empresas WHERE contador_id = auth.uid()
    )
  )
  WITH CHECK (
    empresa_id IN (
      SELECT id FROM empresas WHERE contador_id = auth.uid()
    )
  );
