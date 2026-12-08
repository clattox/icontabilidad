/**
 * Cálculo informativo y simplificado de liquidaciones de sueldo.
 *
 * Las tasas previsionales por defecto son referenciales y editables: la
 * comisión de cada AFP varía, la cotización de salud puede ser mayor al 7%
 * según el plan de Isapre, y el seguro de cesantía depende del tipo de
 * contrato. El impuesto único no se calcula aquí (las tablas cambian cada
 * mes según la UTM) y debe ingresarse manualmente, por ejemplo desde el
 * simulador de sueldo de Previred. Siempre verifica las tasas y topes
 * vigentes antes de usar una liquidación como documento definitivo.
 */

export const TASAS_DEFAULT = {
  afp: 11.44, // 10% cotización + comisión promedio referencial
  salud: 7, // mínimo legal Fonasa/Isapre
  cesantia: 0.6, // trabajador, contrato indefinido
}

export interface DatosLiquidacion {
  sueldoBase: number
  gratificacion: number
  horasExtra: number
  bonos: number
  bonosNoImponibles: number
  porcentajeAfp: number
  porcentajeSalud: number
  porcentajeCesantia: number
  impuestoUnico: number
  otrosDescuentos: number
}

export interface ResultadoLiquidacion {
  totalImponible: number
  totalHaberes: number
  montoAfp: number
  montoSalud: number
  montoCesantia: number
  totalDescuentos: number
  liquidoAPago: number
}

/**
 * Calcula las horas trabajadas entre una hora de entrada y una de salida
 * (formato "HH:MM"). Si la salida es antes que la entrada, asume que el
 * turno cruzó la medianoche (típico en turnos de noche de farmacia).
 */
export function calcularHorasTrabajadas(horaEntrada: string, horaSalida: string): number {
  const [he, me] = horaEntrada.split(':').map(Number)
  const [hs, ms] = horaSalida.split(':').map(Number)
  if ([he, me, hs, ms].some((n) => Number.isNaN(n))) return 0
  let minutos = hs * 60 + ms - (he * 60 + me)
  if (minutos < 0) minutos += 24 * 60 // cruzó la medianoche
  return Math.round((minutos / 60) * 100) / 100
}

/** Horas extra de un día: lo que exceda la jornada diaria pactada. */
export function calcularHorasExtraDia(horasTrabajadas: number, jornadaDiaria: number | null): number {
  if (!jornadaDiaria || jornadaDiaria <= 0) return 0
  return Math.max(0, Math.round((horasTrabajadas - jornadaDiaria) * 100) / 100)
}

export function calcularLiquidacion(d: DatosLiquidacion): ResultadoLiquidacion {
  const totalImponible = d.sueldoBase + d.gratificacion + d.horasExtra + d.bonos
  const totalHaberes = totalImponible + d.bonosNoImponibles

  const montoAfp = Math.round((totalImponible * d.porcentajeAfp) / 100)
  const montoSalud = Math.round((totalImponible * d.porcentajeSalud) / 100)
  const montoCesantia = Math.round((totalImponible * d.porcentajeCesantia) / 100)

  const totalDescuentos = montoAfp + montoSalud + montoCesantia + d.impuestoUnico + d.otrosDescuentos
  const liquidoAPago = totalHaberes - totalDescuentos

  return { totalImponible, totalHaberes, montoAfp, montoSalud, montoCesantia, totalDescuentos, liquidoAPago }
}
