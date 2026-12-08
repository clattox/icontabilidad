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
        className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-1.5 text-sm font-medium text-ink
          hover:bg-background active:bg-border/30 transition-colors
          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
      >
        <Download className="h-3.5 w-3.5" />
        Excel
      </button>
      <button
        onClick={imprimir}
        className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-1.5 text-sm font-medium text-ink
          hover:bg-background active:bg-border/30 transition-colors
          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
      >
        <Printer className="h-3.5 w-3.5" />
        Imprimir / PDF
      </button>
    </div>
  )
}
