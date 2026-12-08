import type { DocumentoCV, TipoDocumentoCV } from '@/types'

/** Tasa de IVA vigente en Chile */
export const TASA_IVA = 0.19

export const TIPOS_DOC: { value: TipoDocumentoCV; label: string }[] = [
  { value: 'factura', label: 'Factura' },
  { value: 'factura_exenta', label: 'Factura exenta' },
  { value: 'boleta', label: 'Boleta' },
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
