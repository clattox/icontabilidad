import type { DocumentoCV, FormaPago, TipoDocumentoCV } from '@/types'

/** Tasa de IVA vigente en Chile */
export const TASA_IVA = 0.19

export const FORMAS_PAGO: { value: FormaPago; label: string }[] = [
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'transferencia', label: 'Transferencia' },
  { value: 'tarjeta', label: 'Tarjeta de débito o crédito' },
  { value: 'credito', label: 'Crédito (por pagar o por cobrar)' },
]

/** Retención por defecto de boletas de honorarios (%). Valor inicial editable: verificar el vigente cada año en sii.cl. */
export const RETENCION_HONORARIOS_DEFECTO = 14.5

export const TIPOS_DOC: { value: TipoDocumentoCV; label: string }[] = [
  { value: 'factura', label: 'Factura' },
  { value: 'factura_exenta', label: 'Factura exenta' },
  { value: 'boleta', label: 'Boleta' },
  { value: 'boleta_honorarios', label: 'Boleta de honorarios' },
  { value: 'nota_credito', label: 'Nota de crédito' },
  { value: 'nota_debito', label: 'Nota de débito' },
  { value: 'otro', label: 'Otro' },
]

/**
 * Las notas de crédito restan del período (anulan o rebajan un documento
 * anterior); todo lo demás suma. Simplificación informativa: no concilia
 * contra el documento original, solo ajusta los totales del mes.
 */
export function signoDoc(tipoDoc: TipoDocumentoCV): 1 | -1 {
  return tipoDoc === 'nota_credito' ? -1 : 1
}

export interface TotalesIva {
  neto: number
  exento: number
  iva: number
  total: number
}

export function sumarTotales(docs: DocumentoCV[]): TotalesIva {
  return docs.reduce(
    (acc, d) => {
      const signo = signoDoc(d.tipo_doc)
      return {
        neto: acc.neto + signo * (d.neto || 0),
        exento: acc.exento + signo * (d.exento || 0),
        iva: acc.iva + signo * (d.iva || 0),
        total: acc.total + signo * (d.total || 0),
      }
    },
    { neto: 0, exento: 0, iva: 0, total: 0 }
  )
}

export interface F29Mes {
  mes: number
  /** Ventas netas del mes (neto de facturas/boletas menos notas de crédito): base del débito fiscal y del PPM. */
  baseImponible: number
  debitoFiscal: number
  creditoFiscal: number
  remanenteAnterior: number
  ivaAPagar: number
  remanenteNuevo: number
}

/** Calcula el F29 informativo mes a mes, arrastrando el remanente de crédito fiscal dentro del año. */
export function calcularF29Anual(docs: DocumentoCV[]): F29Mes[] {
  const resultado: F29Mes[] = []
  let remanente = 0
  for (let mes = 1; mes <= 12; mes++) {
    const delMes = docs.filter((d) => d.mes === mes)
    const ventas = sumarTotales(delMes.filter((d) => d.tipo === 'venta'))
    const compras = sumarTotales(delMes.filter((d) => d.tipo === 'compra'))
    const debitoFiscal = ventas.iva
    const creditoFiscal = compras.iva
    const disponible = creditoFiscal + remanente
    const ivaAPagar = Math.max(debitoFiscal - disponible, 0)
    const remanenteNuevo = Math.max(disponible - debitoFiscal, 0)
    resultado.push({
      mes,
      baseImponible: ventas.neto,
      debitoFiscal,
      creditoFiscal,
      remanenteAnterior: remanente,
      ivaAPagar,
      remanenteNuevo,
    })
    remanente = remanenteNuevo
  }
  return resultado
}

export interface VencimientoF29 {
  fecha: Date
  diasRestantes: number
  mesDeclarado: string
  /** Mes (1-12) y año del período que se declara */
  mesNumero: number
  anioDeclarado: number
}

/** Día de vencimiento por defecto; el valor vigente viene de los parámetros tributarios. */
export const DIA_CORTE_F29 = 12

/**
 * Fecha aproximada del próximo vencimiento del F29 (día 12 del mes siguiente
 * al período que se está declarando). Es una referencia informativa: el
 * plazo real puede extenderse según el día del RUT y si se declara por
 * Internet — siempre verifica el calendario tributario vigente en sii.cl.
 */
export function proximoVencimientoF29(hoy: Date = new Date(), diaCorte: number = DIA_CORTE_F29): VencimientoF29 {
  // El período que se declara es el mes anterior al vencimiento más próximo.
  let anioVenc = hoy.getFullYear()
  let mesVenc = hoy.getMonth() + 1 // vencimiento de este mes, por el período anterior
  if (hoy.getDate() > diaCorte) {
    mesVenc += 1
    if (mesVenc > 12) {
      mesVenc = 1
      anioVenc += 1
    }
  }
  const fecha = new Date(anioVenc, mesVenc - 1, diaCorte)
  const msPorDia = 1000 * 60 * 60 * 24
  const diasRestantes = Math.ceil((fecha.getTime() - hoy.setHours(0, 0, 0, 0)) / msPorDia)
  const mesDeclarado = mesVenc === 1 ? 12 : mesVenc - 1
  const anioDeclarado = mesVenc === 1 ? anioVenc - 1 : anioVenc
  return { fecha, diasRestantes, mesDeclarado: MESES_CORTOS[mesDeclarado - 1], mesNumero: mesDeclarado, anioDeclarado }
}

const MESES_CORTOS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]

/** PPM del mes: tasa (en %) aplicada a la base imponible, redondeado al peso. */
export function calcularPPM(baseImponible: number, tasa: number | null): number {
  if (tasa == null || baseImponible <= 0) return 0
  return Math.round((baseImponible * tasa) / 100)
}
