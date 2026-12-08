'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { formatCLP } from '@/lib/utils'
import { leerHojas, parsearLibroCV, type ResultadoParseoCV } from '@/lib/excelImportCV'
import { TIPOS_DOC } from '@/lib/iva'
import { Upload, FileSpreadsheet, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react'

type Paso = 'subir' | 'revisar' | 'importando' | 'listo'

export default function ImportarLibroCV({
  empresaId,
  periodoId,
  anio,
}: {
  empresaId: string
  periodoId: string
  anio: number
}) {
  const router = useRouter()
  const supabase = createClient()

  const [paso, setPaso] = useState<Paso>('subir')
  const [archivo, setArchivo] = useState<File | null>(null)
  const [hojas, setHojas] = useState<string[]>([])
  const [hojaSeleccionada, setHojaSeleccionada] = useState('')
  const [tipoForzado, setTipoForzado] = useState<'auto' | 'compra' | 'venta'>('auto')
  const [resultado, setResultado] = useState<ResultadoParseoCV | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [resumen, setResumen] = useState<{ importados: number; omitidos: number } | null>(null)

  async function onArchivoSeleccionado(f: File) {
    setError(null)
    setArchivo(f)
    try {
      const nombres = await leerHojas(f)
      setHojas(nombres)
      setHojaSeleccionada(nombres[0])
    } catch {
      setError('No se pudo leer el archivo. Verifica que sea un .xlsx o .xls válido.')
    }
  }

  async function analizar() {
    if (!archivo || !hojaSeleccionada) return
    setError(null)
    setCargando(true)
    try {
      const res = await parsearLibroCV(
        archivo,
        hojaSeleccionada,
        anio,
        tipoForzado === 'auto' ? undefined : tipoForzado
      )
      if (res.filas.length === 0) {
        setError('No se detectaron filas con montos en esta hoja.')
        setCargando(false)
        return
      }
      setResultado(res)
      setPaso('revisar')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al analizar la hoja')
    } finally {
      setCargando(false)
    }
  }

  async function confirmarImportacion() {
    if (!resultado) return
    setCargando(true)
    setError(null)
    setPaso('importando')
    try {
      const filasValidas = resultado.filas.filter((f) => f.valido && f.fecha && f.tipo)
      const aInsertar = filasValidas.map((f) => ({
        empresa_id: empresaId,
        periodo_id: periodoId,
        tipo: f.tipo as 'compra' | 'venta',
        tipo_doc: f.tipoDoc,
        fecha: f.fecha as string,
        mes: Number((f.fecha as string).split('-')[1]),
        folio: f.folio || null,
        rut_contraparte: f.rut || null,
        razon_social_contraparte: f.razonSocial || null,
        neto: f.neto,
        exento: f.exento,
        iva: f.iva,
        total: f.total,
      }))

      for (let i = 0; i < aInsertar.length; i += 500) {
        const lote = aInsertar.slice(i, i + 500)
        const { error: err } = await supabase.from('documentos_cv').insert(lote)
        if (err) throw err
      }

      setResumen({
        importados: aInsertar.length,
        omitidos: resultado.filas.length - aInsertar.length,
      })
      setPaso('listo')
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al importar los documentos')
      setPaso('revisar')
    } finally {
      setCargando(false)
    }
  }

  return (
    <div className="max-w-3xl">
      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {paso === 'subir' && (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center">
          <Upload className="mx-auto mb-3 h-8 w-8 text-gray-400" />
          <p className="mb-1 font-medium text-gray-900">Sube tu planilla de Compras y Ventas</p>
          <p className="mb-4 text-sm text-gray-500 max-w-md mx-auto">
            Funciona con una planilla simple: una fila de encabezado con columnas como{' '}
            <strong>Fecha, Tipo, Tipo Documento, Folio, RUT, Razón Social, Neto, Exento, IVA, Total</strong>.
            El orden de las columnas no importa.
          </p>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
            <FileSpreadsheet className="h-4 w-4" />
            Elegir archivo
            <input
              type="file"
              accept=".xlsx,.xlsm,.xls"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) onArchivoSeleccionado(f)
              }}
            />
          </label>

          {archivo && hojas.length > 0 && (
            <div className="mt-6 border-t pt-6 text-left space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Archivo: {archivo.name}
                </label>
                <label className="mb-1 mt-3 block text-sm font-medium text-gray-700">
                  ¿Qué hoja quieres importar?
                </label>
                <select
                  value={hojaSeleccionada}
                  onChange={(e) => setHojaSeleccionada(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                >
                  {hojas.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Si la hoja no tiene columna &quot;Tipo&quot;, ¿son todas Compras o todas Ventas?
                </label>
                <select
                  value={tipoForzado}
                  onChange={(e) => setTipoForzado(e.target.value as 'auto' | 'compra' | 'venta')}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                >
                  <option value="auto">Detectar desde la columna Tipo</option>
                  <option value="compra">Todas son Compras</option>
                  <option value="venta">Todas son Ventas</option>
                </select>
              </div>
              <button
                onClick={analizar}
                disabled={cargando}
                className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
              >
                {cargando ? 'Analizando...' : 'Analizar hoja'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {paso === 'revisar' && resultado && (
        <div className="space-y-4">
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <p className="text-sm text-gray-600">
              Se detectaron <strong>{resultado.filas.length}</strong> filas con montos en la hoja{' '}
              <strong>{resultado.hoja}</strong>.{' '}
              {resultado.filas.some((f) => !f.valido) && (
                <span className="text-amber-700">
                  {resultado.filas.filter((f) => !f.valido).length} se omitirán por faltarles la fecha o el tipo (compra/venta).
                </span>
              )}
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <h3 className="mb-3 text-sm font-semibold text-gray-900">Vista previa</h3>
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-white">
                  <tr className="text-left text-gray-500">
                    <th className="pb-2 pr-3">Fila</th>
                    <th className="pb-2 pr-3">Fecha</th>
                    <th className="pb-2 pr-3">Tipo</th>
                    <th className="pb-2 pr-3">Documento</th>
                    <th className="pb-2 pr-3">RUT</th>
                    <th className="pb-2 pr-3">Razón Social</th>
                    <th className="pb-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {resultado.filas.map((f) => (
                    <tr
                      key={f.filaExcel}
                      className={`border-t border-gray-100 ${!f.valido ? 'bg-amber-50 text-amber-700' : 'text-gray-900'}`}
                    >
                      <td className="py-1.5 pr-3 text-gray-400">{f.filaExcel}</td>
                      <td className="py-1.5 pr-3">{f.fecha ?? `⚠️ ${f.motivo}`}</td>
                      <td className="py-1.5 pr-3 capitalize">{f.tipo ?? '—'}</td>
                      <td className="py-1.5 pr-3">{TIPOS_DOC.find((t) => t.value === f.tipoDoc)?.label}</td>
                      <td className="py-1.5 pr-3">{f.rut ?? '—'}</td>
                      <td className="py-1.5 pr-3">{f.razonSocial ?? '—'}</td>
                      <td className="py-1.5 text-right">{formatCLP(f.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => setPaso('subir')}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Volver
            </button>
            <button
              onClick={confirmarImportacion}
              disabled={cargando || resultado.filas.every((f) => !f.valido)}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {cargando ? 'Importando...' : `Importar ${resultado.filas.filter((f) => f.valido).length} documentos`}
              <CheckCircle2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {paso === 'importando' && (
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500">
          Importando documentos...
        </div>
      )}

      {paso === 'listo' && resumen && (
        <div className="rounded-xl border border-green-200 bg-green-50 p-6 text-center">
          <CheckCircle2 className="mx-auto mb-3 h-8 w-8 text-green-600" />
          <p className="font-medium text-green-900">
            Se importaron {resumen.importados} documentos
            {resumen.omitidos > 0 && ` (${resumen.omitidos} omitidos)`}.
          </p>
          <button
            onClick={() => {
              setPaso('subir')
              setArchivo(null)
              setResultado(null)
              setResumen(null)
            }}
            className="mt-4 text-sm font-medium text-blue-600 hover:underline"
          >
            Importar otro archivo
          </button>
        </div>
      )}
    </div>
  )
}
