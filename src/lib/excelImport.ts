import * as XLSX from 'xlsx'

/** Una fila de datos ya parseada, lista para convertirse en movimientos */
export interface FilaDetectada {
  filaExcel: number
  fecha: string | null
  nComprobante: string | null
  detalle: string
  /** categoria -> { debe, haber } con los montos > 0 en esa fila */
  montos: Record<string, { debe: number; haber: number }>
}

export interface CategoriaDetectada {
  nombre: string
  colDebe: number | null
  colHaber: number | null
  /** cuántas filas de datos tienen algún monto distinto de cero en esta categoría */
  filasConMonto: number
}

export interface ResultadoParseo {
  hoja: string
  filaEncabezado: number
  categorias: CategoriaDetectada[]
  filas: FilaDetectada[]
}

/** Lee el archivo y devuelve los nombres de las hojas disponibles */
export async function leerHojas(file: File): Promise<string[]> {
  const buf = await file.arrayBuffer()
  const wb = XLSX.read(buf, { type: 'array', bookSheets: true })
  return wb.SheetNames
}

function excelFechaAIso(valor: unknown, anioReferencia: number): string | null {
  if (valor == null || valor === '') return null
  // Fecha serial de Excel
  if (typeof valor === 'number') {
    const d = XLSX.SSF.parse_date_code(valor)
    if (!d) return null
    return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`
  }
  if (valor instanceof Date) {
    return valor.toISOString().slice(0, 10)
  }
  const texto = String(valor).trim()
  // dd/mm/aaaa o dd-mm-aaaa
  const m1 = texto.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/)
  if (m1) {
    let [, dd, mm, yyyy] = m1
    if (yyyy.length === 2) yyyy = `20${yyyy}`
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`
  }
  // "15" (solo día, dentro de una hoja mensual) -> no se puede resolver sin el mes de la hoja
  return null
}

const MESES_ES = [
  'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
  'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'SEPT', 'OCTUBRE', 'OCT', 'NOVIEMBRE', 'NOV', 'DICIEMBRE', 'DIC',
]

function detectarMesDeHoja(nombreHoja: string): number | null {
  const upper = nombreHoja.toUpperCase()
  const idx = [
    'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
    'JULIO', 'AGOSTO', ['SEPTIEMBRE', 'SEPT'], 'OCTUBRE', ['NOVIEMBRE', 'NOV'], 'DICIEMBRE',
  ]
  for (let i = 0; i < idx.length; i++) {
    const variantes = Array.isArray(idx[i]) ? (idx[i] as string[]) : [idx[i] as string]
    if (variantes.some((v) => upper.includes(v))) return i + 1
  }
  return null
}

/**
 * Parsea una hoja estilo "Caja Americano": busca la fila con encabezado FECHA,
 * mapea las columnas DEBE/HABER a su categoría (usando la fila superior con el
 * nombre de la categoría, ignorando columnas en blanco sin categoría asociada),
 * y extrae cada fila de datos con montos distintos de cero.
 */
export async function parsearHojaCaja(
  file: File,
  nombreHoja: string,
  anio: number
): Promise<ResultadoParseo> {
  const buf = await file.arrayBuffer()
  const wb = XLSX.read(buf, { type: 'array', cellDates: false })
  const ws = wb.Sheets[nombreHoja]
  if (!ws) throw new Error(`La hoja "${nombreHoja}" no existe en el archivo`)

  const filas: unknown[][] = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    defval: null,
    raw: true,
  })

  // Buscar la fila de encabezado: la primera que contenga "FECHA" en alguna celda
  let filaEncabezadoIdx = -1
  for (let i = 0; i < Math.min(filas.length, 20); i++) {
    if (filas[i]?.some((c) => typeof c === 'string' && c.trim().toUpperCase() === 'FECHA')) {
      filaEncabezadoIdx = i
      break
    }
  }
  if (filaEncabezadoIdx === -1) {
    throw new Error(
      'No se encontró una fila de encabezado con "FECHA" en las primeras 20 filas de la hoja'
    )
  }

  const filaCat = filas[filaEncabezadoIdx] ?? []
  const filaTipo = filas[filaEncabezadoIdx + 1] ?? []
  const colFecha = 0
  const colComprobante = filaCat.findIndex(
    (c) => typeof c === 'string' && /COMP/i.test(c)
  )
  const colDetalle = filaCat.findIndex(
    (c) => typeof c === 'string' && /DETALLE/i.test(c)
  )

  // Mapear categorías: una categoría empieza cuando hay texto en filaCat;
  // se corta (reset) si aparece una columna totalmente vacía (sin texto y sin DEBE/HABER)
  const categoriasMap = new Map<string, CategoriaDetectada>()
  let lastCat: string | null = null
  const maxCol = Math.max(filaCat.length, filaTipo.length)
  for (let col = 0; col < maxCol; col++) {
    const cat = filaCat[col]
    const tipo = filaTipo[col]
    const catTexto = typeof cat === 'string' ? cat.trim() : null
    const tipoTexto = typeof tipo === 'string' ? tipo.trim().toUpperCase() : null

    if (catTexto) {
      lastCat = catTexto
    } else if (!tipoTexto) {
      lastCat = null // columna completamente en blanco: corta la categoría activa
    }

    if ((tipoTexto === 'DEBE' || tipoTexto === 'HABER') && lastCat) {
      // saltar las columnas ya usadas para fecha/comprobante/detalle
      if (col === colFecha || col === colComprobante || col === colDetalle) continue
      if (!categoriasMap.has(lastCat)) {
        categoriasMap.set(lastCat, {
          nombre: lastCat,
          colDebe: null,
          colHaber: null,
          filasConMonto: 0,
        })
      }
      const entry = categoriasMap.get(lastCat)!
      if (tipoTexto === 'DEBE' && entry.colDebe === null) entry.colDebe = col
      if (tipoTexto === 'HABER' && entry.colHaber === null) entry.colHaber = col
    }
  }

  const mesHoja = detectarMesDeHoja(nombreHoja)
  const filasDatos: FilaDetectada[] = []
  const inicioDatos = filaEncabezadoIdx + 2

  for (let i = inicioDatos; i < filas.length; i++) {
    const row = filas[i]
    if (!row || row.every((c) => c == null || c === '')) continue

    const montos: Record<string, { debe: number; haber: number }> = {}
    let tieneAlgunMonto = false

    for (const cat of categoriasMap.values()) {
      const debeRaw = cat.colDebe != null ? row[cat.colDebe] : null
      const haberRaw = cat.colHaber != null ? row[cat.colHaber] : null
      const debe = typeof debeRaw === 'number' ? debeRaw : 0
      const haber = typeof haberRaw === 'number' ? haberRaw : 0
      if (debe !== 0 || haber !== 0) {
        montos[cat.nombre] = { debe, haber }
        tieneAlgunMonto = true
        cat.filasConMonto++
      }
    }

    if (!tieneAlgunMonto) continue

    const detalleRaw = colDetalle >= 0 ? row[colDetalle] : null
    const detalle = typeof detalleRaw === 'string' ? detalleRaw.trim() : String(detalleRaw ?? '')

    let fecha = excelFechaAIso(row[colFecha], anio)
    if (!fecha && mesHoja) {
      // la celda de fecha puede traer solo el día, o el nombre del mes repetido
      const diaMatch = String(row[colFecha] ?? '').match(/^\d{1,2}$/)
      if (diaMatch) {
        fecha = `${anio}-${String(mesHoja).padStart(2, '0')}-${diaMatch[0].padStart(2, '0')}`
      }
    }

    const compRaw = colComprobante >= 0 ? row[colComprobante] : null

    filasDatos.push({
      filaExcel: i + 1,
      fecha,
      nComprobante: compRaw != null ? String(compRaw) : null,
      detalle,
      montos,
    })
  }

  return {
    hoja: nombreHoja,
    filaEncabezado: filaEncabezadoIdx + 1,
    categorias: Array.from(categoriasMap.values()).filter((c) => c.filasConMonto > 0),
    filas: filasDatos,
  }
}
