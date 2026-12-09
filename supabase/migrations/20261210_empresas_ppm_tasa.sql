-- Tasa de PPM (Pago Provisional Mensual) de la empresa, en porcentaje sobre la base imponible (ventas netas).
-- Ejemplo: 0.25 significa 0,25 %. NULL = aún no configurada.
alter table public.empresas
  add column if not exists ppm_tasa numeric(5,3)
  check (ppm_tasa is null or (ppm_tasa >= 0 and ppm_tasa <= 100));
