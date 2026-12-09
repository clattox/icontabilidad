import * as XLSX from 'xlsx'
import type { TipoDocumentoCV } from '@/types'
import { leerHojas } from './excelImport'

export { leerHojas }

export interface FilaLibroCV {
  filaExcel: number
  fecha: string | null
  tipo: 'compra' | 'venta' | null
  tipoDoc: TipoDocumentoCV
  folio: string | null
  rut: string | null
  razonSocial: string | null
  neto: number
  exento: number
  iva: number
  total: number
  valido: boolean
  motivo?: string
}

export interface ResultadoParseoCV {
  hoja: string
  filaEncabezado: number
  filas: FilaLibroCV[]
}

/**
 * Lee el archivo como libro de SheetJS. Los CSV (como los del SII) se leen como
 * texto crudo en UTF-8: así las fechas dd/mm/aaaa no se reinterpretan como
 * mm/dd (01/12/2026 pasaba a 12 de enero) y las tildes no se corrompen.
 */
async function leerLibroXLSX(file: File): Promise<XLSX.WorkBook> {
  const buf = await file.arrayBuffer()
  if (/\.(csv|txt)$/i.test(file.name)) {
    let texto: string
    try {
      texto = new TextDecoder('utf-8', { fatal: true }).decode(buf)
    } catch {
      texto = new TextDecoder('latin1').decode(buf)
    }
    return XLSX.read(texto, { type: 'string', raw: true })
  }
  return XLSX.read(buf, { type: 'array', cellDates: false })
}

function normalizar(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

const ALIASES: Record<string, string[]> = {
  fecha: ['fecha', 'fecha docto', 'fecha emision'],
  tipo: ['tipo', 'compra/venta', 'compraventa'],
  tipoDoc: ['tipo documento', 'tipodoc', 'documento', 'tipo doc'],
  folio: ['folio', 'n folio', 'numero folio', 'nro folio'],
  rut: ['rut', 'rut contraparte', 'rut cliente', 'rut proveedor'],
  razonSocial: [
    'razon social',
    'razon social contraparte',
    'nombre',
    'cliente',
    'proveedor',
    'razon',
  ],
  neto: ['neto', 'monto neto'],
  exento: ['exento', 'monto exento'],
  iva: ['iva', 'monto iva', 'monto iva recuperable'],
  total: ['total', 'monto total'],
}

// Códigos de "Tipo Doc" del SII (Registro de Compras y Ventas) más comunes,
// mapeados a nuestros tipos internos. El RCV del SII trae el código numérico
// en vez del texto (a diferencia de una planilla manual tipo "Factura").
const CODIGOS_SII_TIPO_DOC: Record<string, TipoDocumentoCV> = {
  '33': 'factura',
  '34': 'factura_exenta',
  '39': 'boleta',
  '41': 'boleta',
  '46': 'factura',
  '56': 'nota_debito',
  '61': 'nota_credito',
}

function excelFechaAIso(valor: unknown, anioReferencia: number): string | null {
  if (valor == null || valor === '') return null
  if (typeof valor === 'number') {
    const d = XLSX.SSF.parse_date_code(valor)
    if (!d) return null
    return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`
  }
  if (valor instanceof Date) {
    return valor.toISOString().slice(0, 10)
  }
  const texto = String(valor).trim()
  const m1 = texto.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/)
  if (m1) {
    let [, dd, mm, yyyy] = m1
    if (yyyy.length === 2) yyyy = `20${yyyy}`
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`
  }
  const m2 = texto.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (m2) {
    const [, yyyy, mm, dd] = m2
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`
  }
  const soloDia = texto.match(/^\d{1,2}$/)
  if (soloDia) return null // se resuelve afuera si se conoce el mes de la hoja
  return null
}

function detectarTipo(valor: unknown): 'compra' | 'venta' | null {
  if (valor == null) return null
  const v = normalizar(String(valor))
  if (['compra', 'c', 'compras'].includes(v)) return 'compra'
  if (['venta', 'v', 'ventas'].includes(v)) return 'venta'
  return null
}

function detectarTipoDoc(valor: unknown): TipoDocumentoCV {
  if (valor == null) return 'factura'
  const v = normalizar(String(valor))
  const soloCodigo = v.match(/^\d+/)?.[0]
  if (soloCodigo && CODIGOS_SII_TIPO_DOC[soloCodigo]) return CODIGOS_SII_TIPO_DOC[soloCodigo]
  if (v.includes('exenta')) return 'factura_exenta'
  if (v.includes('boleta')) return 'boleta'
  if (v.includes('nota') && v.includes('credito')) return 'nota_credito'
  if (v.includes('nota') && v.includes('debito')) return 'nota_debito'
  if (v.includes('factura')) return 'factura'
  if (v === 'otro') return 'otro'
  return 'otro'
}

function numero(valor: unknown): number {
  if (typeof valor === 'number') return valor
  if (typeof valor === 'string') {
    const limpio = valor.replace(/\./g, '').replace(',', '.').replace(/[^0-9.-]/g, '')
    const n = Number(limpio)
    return Number.isFinite(n) ? n : 0
  }
  return 0
}

/**
 * Parsea una planilla simple de Compras/Ventas: una fila de encabezado con
 * columnas como Fecha, Tipo, Tipo Documento, Folio, RUT, Razón Social, Neto,
 * Exento, IVA y Total (el orden no importa, se detectan por nombre).
 *
 * Si la hoja no trae columna "Tipo" (por ejemplo, una planilla que es solo de
 * ventas), se puede indicar `tipoForzado` para aplicarlo a todas las filas.
 */
export async function parsearLibroCV(
  file: File,
  nombreHoja: string,
  anioReferencia: number,
  tipoForzado?: 'compra' | 'venta'
): Promise<ResultadoParseoCV> {
  const wb = await leerLibroXLSX(file)
  const ws = wb.Sheets[nombreHoja]
  if (!ws) throw new Error(`La hoja "${nombreHoja}" no existe en el archivo`)

  const filas: unknown[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true })

  let filaEncabezadoIdx = -1
  let columnas: Record<string, number> = {}
  for (let i = 0; i < Math.min(filas.length, 10); i++) {
    const fila = filas[i] ?? []
    const mapa: Record<string, number> = {}
    for (let col = 0; col < fila.length; col++) {
      const celda = fila[col]
      if (typeof celda !== 'string' || !celda.trim()) continue
      const norm = normalizar(celda)
      for (const [campo, alias] of Object.entries(ALIASES)) {
        if (mapa[campo] !== undefined) continue
        if (alias.some((a) => norm === a)) mapa[campo] = col
      }
    }
    // Consideramos encabezado válido si al menos detecta fecha + (neto o total)
    if (mapa.fecha !== undefined && (mapa.neto !== undefined || mapa.total !== undefined)) {
      filaEncabezadoIdx = i
      columnas = mapa
      break
    }
  }

  if (filaEncabezadoIdx === -1) {
    throw new Error(
      'No se encontró una fila de encabezado reconocible. Asegúrate de tener columnas como Fecha, Neto, IVA y Total.'
    )
  }

  const filasDatos: FilaLibroCV[] = []
  for (let i = filaEncabezadoIdx + 1; i < filas.length; i++) {
    const row = filas[i]
    if (!row || row.every((c) => c == null || c === '')) continue

    const fecha = excelFechaAIso(columnas.fecha !== undefined ? row[columnas.fecha] : null, anioReferencia)
    const tipo = tipoForzado ?? (columnas.tipo !== undefined ? detectarTipo(row[columnas.tipo]) : null)
    const tipoDoc = columnas.tipoDoc !== undefined ? detectarTipoDoc(row[columnas.tipoDoc]) : 'factura'
    const folioRaw = columnas.folio !== undefined ? row[columnas.folio] : null
    const rutRaw = columnas.rut !== undefined ? row[columnas.rut] : null
    const razonRaw = columnas.razonSocial !== undefined ? row[columnas.razonSocial] : null
    const neto = columnas.neto !== undefined ? numero(row[columnas.neto]) : 0
    const exento = columnas.exento !== undefined ? numero(row[columnas.exento]) : 0
    const iva = columnas.iva !== undefined ? numero(row[columnas.iva]) : 0
    const total = columnas.total !== undefined ? numero(row[columnas.total]) : neto + exento + iva

    if (neto === 0 && exento === 0 && iva === 0 && total === 0) continue

    let motivo: string | undefined
    if (!fecha) motivo = 'Sin fecha reconocible'
    else if (!tipo) motivo = 'No se pudo determinar si es Compra o Venta'

    filasDatos.push({
      filaExcel: i + 1,
      fecha,
      tipo,
      tipoDoc,
      folio: folioRaw != null ? String(folioRaw).trim() : null,
      rut: rutRaw != null ? String(rutRaw).trim() : null,
      razonSocial: razonRaw != null ? String(razonRaw).trim() : null,
      neto,
      exento,
      iva,
      total,
      valido: !motivo,
      motivo,
    })
  }

  return { hoja: nombreHoja, filaEncabezado: filaEncabezadoIdx + 1, filas: filasDatos }
}

// Encabezados del resumen mensual de Ventas que entrega el SII (Registro de
// Compras y Ventas, pestaña Ventas) cuando no hay detalle por documento: una
// fila por tipo de documento con los totales acumulados del mes.
const ALIASES_RESUMEN_VENTAS: Record<string, string[]> = {
  etiqueta: ['tipo documento'],
  exento: ['monto exento'],
  neto: ['monto neto'],
  iva: ['monto iva'],
  total: ['monto total'],
}

function codigoDesdeEtiqueta(etiqueta: string): string | null {
  return etiqueta.match(/\((\d+)\)\s*$/)?.[1] ?? null
}

function ultimoDiaMes(anio: number, mes: number): string {
  const ultimoDia = new Date(anio, mes, 0).getDate()
  return `${anio}-${String(mes).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`
}

/** Intenta adivinar el mes (1-12) a partir de un nombre de archivo tipo
 * RCV_RESUMEN_VENTA_12345678-9_202612.csv (año+mes al final, formato AAAAMM). */
export function detectarMesDesdeNombreArchivo(nombreArchivo: string): number | null {
  // Se busca al final del nombre (antes de la extensión) para no confundirse
  // con el RUT u otros números que el SII incluye en medio del nombre.
  const sinExtension = nombreArchivo.replace(/\.[^.]+$/, '')
  const m = sinExtension.match(/(\d{4})(\d{2})$/)
  if (!m) return null
  const mes = Number(m[2])
  return mes >= 1 && mes <= 12 ? mes : null
}

/**
 * Parsea el resumen mensual de Ventas del SII: una fila por tipo de documento
 * (ej. "Total Oper. del mes Boleta Electr.(39)") con los totales del período,
 * sin detalle por documento individual (el SII no entrega ese detalle para
 * documentos que el propio contribuyente emite). Cada fila del resumen se
 * registra como un único documento agregado, fechado el último día del mes
 * indicado, ya que para el IVA débito fiscal y los totales del período el
 * detalle documento por documento no agrega información que el resumen no
 * tenga.
 */
export async function parsearResumenVentasSII(
  file: File,
  nombreHoja: string,
  anio: number,
  mes: number
): Promise<ResultadoParseoCV> {
  const wb = await leerLibroXLSX(file)
  const ws = wb.Sheets[nombreHoja]
  if (!ws) throw new Error(`La hoja "${nombreHoja}" no existe en el archivo`)

  const filas: unknown[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true })

  let filaEncabezadoIdx = -1
  let columnas: Record<string, number> = {}
  for (let i = 0; i < Math.min(filas.length, 10); i++) {
    const fila = filas[i] ?? []
    const mapa: Record<string, number> = {}
    for (let col = 0; col < fila.length; col++) {
      const celda = fila[col]
      if (typeof celda !== 'string' || !celda.trim()) continue
      const norm = normalizar(celda)
      for (const [campo, alias] of Object.entries(ALIASES_RESUMEN_VENTAS)) {
        if (mapa[campo] !== undefined) continue
        if (alias.some((a) => norm === a)) mapa[campo] = col
      }
    }
    if (mapa.etiqueta !== undefined && (mapa.neto !== undefined || mapa.total !== undefined)) {
      filaEncabezadoIdx = i
      columnas = mapa
      break
    }
  }

  if (filaEncabezadoIdx === -1) {
    throw new Error(
      'No se encontró una fila de encabezado reconocible. Este importador espera el resumen del SII con columnas "Tipo Documento", "Monto Neto", "Monto IVA" y "Monto Total".'
    )
  }

  const fecha = ultimoDiaMes(anio, mes)
  const filasDatos: FilaLibroCV[] = []
  for (let i = filaEncabezadoIdx + 1; i < filas.length; i++) {
    const row = filas[i]
    if (!row || row.every((c) => c == null || c === '')) continue

    const etiquetaRaw = columnas.etiqueta !== undefined ? row[columnas.etiqueta] : null
    const etiqueta = etiquetaRaw != null ? String(etiquetaRaw).trim() : ''
    if (!etiqueta) continue

    const codigo = codigoDesdeEtiqueta(etiqueta)
    const tipoDoc = (codigo && CODIGOS_SII_TIPO_DOC[codigo]) || detectarTipoDoc(etiqueta)

    const neto = columnas.neto !== undefined ? numero(row[columnas.neto]) : 0
    const exento = columnas.exento !== undefined ? numero(row[columnas.exento]) : 0
    const iva = columnas.iva !== undefined ? numero(row[columnas.iva]) : 0
    const total = columnas.total !== undefined ? numero(row[columnas.total]) : neto + exento + iva

    if (neto === 0 && exento === 0 && iva === 0 && total === 0) continue

    filasDatos.push({
      filaExcel: i + 1,
      fecha,
      tipo: 'venta',
      tipoDoc,
      folio: null,
      rut: null,
      razonSocial: `Resumen mensual SII — ${etiqueta}`,
      neto,
      exento,
      iva,
      total,
      valido: true,
    })
  }

  return { hoja: nombreHoja, filaEncabezado: filaEncabezadoIdx + 1, filas: filasDatos }
}
