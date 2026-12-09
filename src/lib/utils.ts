import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Formatea RUT chileno: 12345678-9 */
export function formatRut(rut: string): string {
  const clean = rut.replace(/[^0-9kK]/g, '').toUpperCase()
  if (clean.length < 2) return clean
  const body = clean.slice(0, -1)
  const dv = clean.slice(-1)
  const formatted = body.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${formatted}-${dv}`
}

/** Valida RUT chileno */
export function validarRut(rut: string): boolean {
  const clean = rut.replace(/[^0-9kK]/g, '').toUpperCase()
  if (clean.length < 2) return false
  const body = clean.slice(0, -1)
  const dvIngresado = clean.slice(-1)
  let suma = 0
  let multiplo = 2
  for (let i = body.length - 1; i >= 0; i--) {
    suma += parseInt(body[i]) * multiplo
    multiplo = multiplo < 7 ? multiplo + 1 : 2
  }
  const dvCalculado = 11 - (suma % 11)
  const dvEsperado =
    dvCalculado === 11 ? '0' : dvCalculado === 10 ? 'K' : String(dvCalculado)
  return dvIngresado === dvEsperado
}

/** Nombre del mes en español */
export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

/** Formatea número como pesos chilenos */
export function formatCLP(n: number): string {
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    minimumFractionDigits: 0,
  }).format(n)
}

/**
 * Replica en el cliente la misma regla que la función perfil_bloqueado()
 * en la base de datos (RLS): el perfil queda bloqueado (solo ver/exportar,
 * no crear ni editar) si está desactivado manualmente o si su trial venció
 * sin haber cambiado de plan. Esto es solo para mostrar el aviso en la UI;
 * el bloqueo real lo aplica Supabase vía RLS.
 */
export function perfilBloqueado(perfil: { activo: boolean; plan: string; trial_vence_el: string | null }): boolean {
  if (!perfil.activo) return true
  if (perfil.plan !== 'trial' || !perfil.trial_vence_el) return false
  return new Date(perfil.trial_vence_el + 'T00:00:00') < new Date(new Date().toDateString())
}

/** Días transcurridos desde una fecha (ISO yyyy-mm-dd), para contar el plazo de 90 días hasta la eliminación elegible */
export function diasDesde(fechaIso: string): number {
  const ms = new Date(new Date().toDateString()).getTime() - new Date(fechaIso + 'T00:00:00').getTime()
  return Math.floor(ms / (1000 * 60 * 60 * 24))
}

const MENSAJE_CUENTA_BLOQUEADA =
  'Tu cuenta está bloqueada (trial vencido o cuenta desactivada): puedes ver y exportar tu información, pero no crear ni editar, hasta regularizar tu plan.'

/**
 * Cuando una operación de crear/editar es rechazada por la política RLS de
 * perfil_bloqueado() (ver migración 20261209_trial_y_bloqueo.sql), Postgres
 * devuelve el código 42501. Esta función detecta ese caso para mostrar un
 * mensaje claro en vez de un error genérico; para cualquier otro error,
 * devuelve el mensaje por defecto que cada formulario ya tenía.
 */
export function mensajeErrorGuardado(
  error: { code?: string; message?: string } | null | undefined,
  mensajePorDefecto: string
): string {
  if (error?.code === '42501') return MENSAJE_CUENTA_BLOQUEADA
  return mensajePorDefecto
}
