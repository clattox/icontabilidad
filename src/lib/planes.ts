import type { Plan } from '@/types'

/**
 * Máximo de empresas sugerido por plan. Son valores PROVISORIOS (pendientes de
 * validar con contadores). El límite real de cada cuenta es `perfiles.max_empresas`;
 * estos valores solo se usan para rellenar ese campo en el panel de superusuario
 * al cambiar el plan, y siguen siendo editables cuenta por cuenta.
 * El trial (3) coincide con el trigger crear_perfil_usuario.
 */
export const EMPRESAS_POR_PLAN: Record<Plan, number> = {
  trial: 3,
  free: 1,
  basico: 20,
  pro: 70,
}
