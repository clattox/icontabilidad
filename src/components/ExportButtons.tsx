'use client'

import * as XLSX from 'xlsx'
import { Download, Printer } from 'lucide-react'

export default function ExportButtons({
  filename,
  sheetName,
  data,
}: {
  /** Nombre del archivo sin extensión */
  filename: string
  sheetName: string
  /** Filas en formato array-de-arrays, incluyendo la fila de encabezado */
  data: (string | number)[][]
}) {
  function descargarExcel() {
    const ws = XLSX.utils.aoa_to_sheet(data)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31))
    XLSX.writeFile(wb, `${filename}.xlsx`)
  }

  function imprimir() {
    window.print()
  }

  return (
    <div className="flex gap-2 print:hidden">
      <button
        onClick={descargarExcel}
        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
      >
        <Download className="h-3.5 w-3.5" />
        Excel
      </button>
      <button
        onClick={imprimir}
        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
      >
        <Printer className="h-3.5 w-3.5" />
        Imprimir / PDF
      </button>
    </div>
  )
}
