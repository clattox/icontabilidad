import { createClient } from '@/lib/supabase/server'
import { cargarParametros } from '@/lib/parametros'
import { obtenerIndicadores } from '@/lib/indicadores'
import BarraIndicadores from './BarraIndicadores'

/** Versión de servidor para el layout del panel (se envuelve en <Suspense> para no frenar la página). */
export default async function BarraGlobal() {
  const supabase = await createClient()
  const [parametros, indicadores] = await Promise.all([cargarParametros(supabase), obtenerIndicadores()])
  return <BarraIndicadores indicadores={indicadores} ivaTasa={parametros.ivaTasa} ingresoMinimo={parametros.ingresoMinimo} />
}
