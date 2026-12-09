-- Caja Americano pasa a registrar cada transacción como un asiento de
-- doble entrada real: una cuenta que aumenta (Debe) y una que disminuye
-- (Haber), con el mismo monto, insertadas como dos filas de `movimientos`
-- vinculadas por `asiento_id`.
--
-- Antes, cada movimiento se registraba como UNA sola fila (una cuenta, un
-- monto, Ingreso o Egreso), y el usuario debía crear manualmente la
-- contrapartida en otra fila aparte, sin que el sistema validara que
-- ambas existieran ni que calzaran en monto. Esto permitía descuadres
-- silenciosos entre Activo y Pasivo+Patrimonio (ver Balance General).
--
-- `asiento_id` es nullable para no romper los movimientos históricos de
-- una sola pata (quedan con asiento_id = null, tal como están).
--
-- Ejecutar manualmente en Supabase SQL Editor.

alter table movimientos
  add column if not exists asiento_id uuid;

create index if not exists movimientos_asiento_id_idx
  on movimientos (asiento_id)
  where asiento_id is not null;

comment on column movimientos.asiento_id is
  'Agrupa las dos filas (debe/haber) de un mismo asiento de doble entrada. Null en movimientos antiguos de una sola pata.';
