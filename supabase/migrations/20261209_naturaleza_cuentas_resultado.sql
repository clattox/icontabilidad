-- Fix: Balance General no mostraba Egresos.
--
-- Causa raíz: las cuentas de tipo 'resultado' (ingreso/gasto) no tenían
-- forma de distinguir si son de naturaleza Ingreso o Gasto. El Estado de
-- Resultados asumía que todo lo que crecía por "debe" era Ingreso y todo
-- lo que crecía por "haber" era Egreso, pero el sistema registra Ingreso/
-- Egreso en Caja Americano según el flujo de caja (entra/sale plata), no
-- según si la cuenta es de ingreso o de gasto contable. Esto hacía que
-- cuentas de gasto (ej: MERCADERIA usada como costo de ventas, HONORARIOS
-- pagados) que crecen por "debe" aparecieran como Ingreso en vez de Egreso.
--
-- Esta migración agrega una clasificación explícita (naturaleza) a las
-- cuentas de tipo 'resultado', para que el usuario pueda indicar cuáles
-- son de Ingreso y cuáles son de Gasto.
--
-- Ejecutar manualmente en Supabase SQL Editor.

alter table plan_cuentas
  add column if not exists naturaleza text
  check (naturaleza in ('ingreso', 'gasto'));

-- Por compatibilidad hacia atrás: todas las cuentas de tipo 'resultado'
-- existentes se marcan como 'ingreso' por defecto (comportamiento idéntico
-- al actual, donde todo se mostraba como Ingreso). El usuario deberá
-- entrar a Plan de Cuentas y reclasificar manualmente las cuentas que en
-- realidad son de Gasto (ej: Mercadería cuando se usa como costo de
-- ventas, Honorarios pagados, Arriendo, etc.) marcándolas como 'gasto'.
update plan_cuentas
  set naturaleza = 'ingreso'
  where tipo = 'resultado' and naturaleza is null;

comment on column plan_cuentas.naturaleza is
  'Para cuentas tipo=resultado: si es de naturaleza Ingreso o Gasto. Null para cuentas activo/pasivo/orden.';
