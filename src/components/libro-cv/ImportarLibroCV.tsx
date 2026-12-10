'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { contabilizarDocumentos } from '@/lib/contabilizar'
import { createClient } from '@/lib/supabase/client'
import { formatCLP, mensajeErrorGuardado } from '@/lib/utils'
import {
  leerHojas,
  parsearLibroCV,
  parsearResumenVentasSII,
  detectarMesDesdeNombreArchivo,
  type ResultadoParseoCV,
} from '@/lib/excelImportCV'
import { TIPOS_DOC, FORMAS_PAGO } from '@/lib/iva'
import type { DocumentoCV, FormaPago, PlanCuenta } from '@/types'
import { Upload, FileSpreadsheet, ArrowRight, CheckCircle2, AlertCircle, Info } from 'lucide-react'

type Paso = 'subir' | 'revisar' | 'importando' | 'listo'
type ModoImportacion = 'detallado' | 'resumenVentasSII'

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

export default function ImportarLibroCV({
  empresaId,
  periodoId,
  anio,
  cuentas,
  modoInicial = 'detallado',
  mesesDeclarados = [],
}: {
  empresaId: string
  periodoId: string
  anio: number
  cuentas: PlanCuenta[]
  modoInicial?: ModoImportacion
  mesesDeclarados?: number[]
}) {
  const router = useRouter()
  const supabase = createClient()

  const [paso, setPaso] = useState<Paso>('subir')
  const [modo, setModo] = useState<ModoImportacion>(modoInicial)
  const [archivo, setArchivo] = useState<File | null>(null)
  const [hojas, setHojas] = useState<string[]>([])
  const [hojaSeleccionada, setHojaSeleccionada] = useState('')
  const [tipoForzado, setTipoForzado] = useState<'auto' | 'compra' | 'venta'>('auto')
  const [mesResumen, setMesResumen] = useState<number>(new Date().getMonth() + 1)
  const [resultado, setResultado] = useState<ResultadoParseoCV | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [cuentaPorFila, setCuentaPorFila] = useState<Record<number, string>>({})
  const [pagoPorFila, setPagoPorFila] = useState<Record<number, FormaPago | ''>>({})
  const [resumen, setResumen] = useState<{ importados: number; omitidos: number } | null>(null)

  async function onArchivoSeleccionado(f: File) {
    setError(null)
    setArchivo(f)
    const mesDetectado = detectarMesDesdeNombreArchivo(f.name)
    if (mesDetectado) setMesResumen(mesDetectado)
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
      const res =
        modo === 'resumenVentasSII'
          ? await parsearResumenVentasSII(archivo, hojaSeleccionada, anio, mesResumen)
          : await parsearLibroCV(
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
      setCuentaPorFila({})
      setPagoPorFila({})
      setPaso('revisar')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al analizar la hoja')
    } finally {
      setCargando(false)
    }
  }

  const filasValidas = resultado?.filas.filter((f) => f.valido && f.fecha && f.tipo) ?? []
  const faltanDatos = filasValidas.some((f) => !cuentaPorFila[f.filaExcel] || !pagoPorFila[f.filaExcel])

  function aplicarATodas(campo: 'cuenta' | 'pago', valor: string) {
    if (!valor) return
    const asignar = <T,>(prev: Record<number, T>) => {
      const next = { ...prev }
      for (const f of filasValidas) next[f.filaExcel] = valor as T
      return next
    }
    if (campo === 'cuenta') setCuentaPorFila(asignar)
    else setPagoPorFila(asignar)
  }

  function opcionesCuenta(tipo: 'compra' | 'venta' | null) {
    const sugerida = tipo === 'venta' ? 'ingreso' : 'gasto'
    const sugeridas = cuentas.filter((c) => c.naturaleza === sugerida)
    const otras = cuentas.filter((c) => c.naturaleza !== sugerida)
    const opcion = (c: PlanCuenta) => (
      <option key={c.id} value={c.id}>
        {c.codigo} {c.nombre}
      </option>
    )
    return (
      <>
        {sugeridas.length > 0 && <optgroup label={tipo === 'venta' ? 'Ingresos' : 'Gastos'}>{sugeridas.map(opcion)}</optgroup>}
        {otras.length > 0 && <optgroup label="Otras cuentas">{otras.map(opcion)}</optgroup>}
      </>
    )
  }

  /** Cuenta cuántas filas a importar ya existen en el período (para avisar antes de duplicar). */
  async function contarRepetidos(): Promise<number> {
    const { data } = await supabase
      .from('documentos_cv')
      .select('tipo, tipo_doc, folio, rut_contraparte, fecha, total, razon_social_contraparte')
      .eq('periodo_id', periodoId)
    const existentes = new Set(
      (data ?? []).map((d) =>
        d.folio
          ? `${d.tipo}|${d.tipo_doc}|${d.folio}|${d.rut_contraparte ?? ''}`
          : `${d.tipo}|${d.tipo_doc}|${d.fecha}|${d.total}|${d.razon_social_contraparte ?? ''}`
      )
    )
    return filasValidas.filter((f) =>
      existentes.has(
        f.folio
          ? `${f.tipo}|${f.tipoDoc}|${f.folio}|${f.rut ?? ''}`
          : `${f.tipo}|${f.tipoDoc}|${f.fecha}|${f.total}|${f.razonSocial ?? ''}`
      )
    ).length
  }

  async function confirmarImportacion() {
    if (!resultado) return
    setCargando(true)
    setError(null)
    const mesesAfectados = [...new Set(filasValidas.map((f) => Number((f.fecha as string).split('-')[1])))].filter((m) =>
      mesesDeclarados.includes(m)
    )
    if (mesesAfectados.length > 0) {
      const ok = confirm(
        `Estos documentos incluyen meses con el F29 ya declarado (mes ${mesesAfectados.join(', ')}).\n\n` +
          'Importarlos cambia el IVA de esos meses y puede dejarlo distinto a lo que presentaste al SII.\n\n¿Quieres continuar de todas formas?'
      )
      if (!ok) {
        setCargando(false)
        return
      }
    }
    const repetidos = await contarRepetidos()
    if (repetidos > 0) {
      const sigue = confirm(
        `${repetidos} de estos documentos parecen ya estar en el Libro de Compras y Ventas (mismo tipo, folio y RUT, o mismo monto y fecha en los resúmenes).\n\n` +
          'Si importas igual, quedarán duplicados y el IVA y los asientos se contarán dos veces.\n\n' +
          '¿Quieres importar de todas formas?'
      )
      if (!sigue) {
        setCargando(false)
        return
      }
    }
    setPaso('importando')
    try {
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
        cuenta_id: cuentaPorFila[f.filaExcel],
        forma_pago: pagoPorFila[f.filaExcel] as FormaPago,
      }))

      for (let i = 0; i < aInsertar.length; i += 500) {
        const lote = aInsertar.slice(i, i + 500)
        const { data: creados, error: err } = await supabase.from('documentos_cv').insert(lote).select('*')
        if (err) throw err
        await contabilizarDocumentos(supabase, creados as DocumentoCV[])
      }

      setResumen({
        importados: aInsertar.length,
        omitidos: resultado.filas.length - aInsertar.length,
      })
      setPaso('listo')
      router.refresh()
    } catch (e) {
      const err = e as { code?: string; message?: string }
      setError(mensajeErrorGuardado(err, err?.message ?? 'Error al importar los documentos'))
      setPaso('revisar')
    } finally {
      setCargando(false)
    }
  }

  return (
    <div className="max-w-5xl">
      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-control border border-danger/25 bg-danger/[0.08] p-3 text-sm text-danger">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {paso === 'subir' && (
        <div className="rounded-card border border-dashed border-border bg-surface p-8 text-center">
          <Upload className="mx-auto mb-3 h-8 w-8 text-muted" />
          <p className="mb-1 font-medium text-ink">
            {modo === 'resumenVentasSII' ? 'Sube el resumen de Ventas del SII' : 'Sube el detalle de Compras del SII (o tu planilla)'}
          </p>

          <p className="mb-4 text-sm text-muted">
            {modo === 'resumenVentasSII' ? 'Archivo de Ventas.' : 'Archivo de Compras.'}{' '}
            <button
              type="button"
              onClick={() => setModo(modo === 'resumenVentasSII' ? 'detallado' : 'resumenVentasSII')}
              className="text-brand underline underline-offset-2 hover:text-brand-hover
                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
            >
              {modo === 'resumenVentasSII' ? 'Cambiar a Compras' : 'Cambiar a Ventas'}
            </button>
          </p>

          <p className="mb-4 text-sm text-muted max-w-md mx-auto">
            {modo === 'detallado' ? (
              <>
                Funciona con una planilla simple: una fila de encabezado con columnas como{' '}
                <strong>Fecha, Tipo, Tipo Documento, Folio, RUT, Razón Social, Neto, Exento, IVA, Total</strong>.
                El orden de las columnas no importa. También reconoce el export &quot;Descargar Detalles&quot;
                de Compras del SII.
              </>
            ) : (
              <>
                Para el resumen que entrega el SII cuando las Ventas no tienen detalle por documento
                (columnas <strong>Tipo Documento, Total Documentos, Monto Exento, Monto Neto, Monto IVA, Monto Total</strong>).
                Cada fila se registrará como un documento agregado por tipo, fechado el último día del mes.
              </>
            )}
          </p>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-control bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover
            focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--color-focus)]">
            <FileSpreadsheet className="h-4 w-4" />
            Elegir archivo
            <input
              type="file"
              accept=".xlsx,.xlsm,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) onArchivoSeleccionado(f)
              }}
            />
          </label>

          <p className="mt-3 text-sm text-muted">
            ¿Aún no tienes el archivo?{' '}
            <a
              href="https://www.sii.cl"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-sii underline decoration-sii-acento decoration-2 underline-offset-2 hover:text-sii-hover
                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
            >
              Ir al SII
              <span className="sr-only"> (se abre en una pestaña nueva)</span>
            </a>{' '}
            y descárgalo desde el Registro de Compras y Ventas.
          </p>

          {archivo && hojas.length > 0 && (
            <div className="mt-6 border-t border-border pt-6 text-left space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-ink">
                  Archivo: {archivo.name}
                </label>
                <label className="mb-1 mt-3 block text-sm font-medium text-ink">
                  ¿Qué hoja quieres importar?
                </label>
                <select
                  value={hojaSeleccionada}
                  onChange={(e) => setHojaSeleccionada(e.target.value)}
                  className="w-full rounded-control border border-border bg-surface text-ink px-3 py-2 text-sm
                    focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                >
                  {hojas.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
              {modo === 'detallado' ? (
                <div>
                  <label className="mb-1 block text-sm font-medium text-ink">
                    Si la hoja no tiene columna &quot;Tipo&quot;, ¿son todas Compras o todas Ventas?
                  </label>
                  <select
                    value={tipoForzado}
                    onChange={(e) => setTipoForzado(e.target.value as 'auto' | 'compra' | 'venta')}
                    className="w-full rounded-control border border-border bg-surface text-ink px-3 py-2 text-sm
                      focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                  >
                    <option value="auto">Detectar desde la columna Tipo</option>
                    <option value="compra">Todas son Compras</option>
                    <option value="venta">Todas son Ventas</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-sm font-medium text-ink">
                    ¿De qué mes es este resumen?
                  </label>
                  <select
                    value={mesResumen}
                    onChange={(e) => setMesResumen(Number(e.target.value))}
                    className="w-full rounded-control border border-border bg-surface text-ink px-3 py-2 text-sm
                      focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                  >
                    {MESES.map((nombre, idx) => (
                      <option key={nombre} value={idx + 1}>
                        {nombre} {anio}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <button
                onClick={analizar}
                disabled={cargando}
                className="inline-flex items-center gap-2 rounded-control bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50
                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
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
          <div className="rounded-card border border-border bg-surface p-4">
            <p className="text-sm text-muted">
              Se detectaron <strong className="text-ink">{resultado.filas.length}</strong> filas con montos en la hoja{' '}
              <strong className="text-ink">{resultado.hoja}</strong>.{' '}
              {resultado.filas.some((f) => !f.valido) && (
                <span className="text-warning">
                  {resultado.filas.filter((f) => !f.valido).length} se omitirán por faltarles la fecha o el tipo (compra/venta).
                </span>
              )}
            </p>
          </div>

          <div className="rounded-card border border-border bg-surface p-4">
            <h3 className="mb-3 text-sm font-semibold text-ink">Vista previa</h3>
            {cuentas.length === 0 ? (
              <p className="mb-3 rounded-control border border-warning/25 bg-warning/[0.08] p-3 text-sm text-warning">
                Esta empresa aún no tiene cuentas en su Plan de Cuentas. Créalas primero para poder asignar una cuenta a cada documento.
              </p>
            ) : (
              <div className="mb-4 grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-medium text-ink">
                  Aplicar la misma cuenta a todas las filas
                  <select
                    value=""
                    onChange={(e) => aplicarATodas('cuenta', e.target.value)}
                    className="mt-1 w-full rounded-control border border-border bg-surface text-ink px-2 py-1 text-xs
                      focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                  >
                    <option value="">Elegir cuenta…</option>
                    {opcionesCuenta(filasValidas[0]?.tipo ?? null)}
                  </select>
                </label>
                <label className="block text-xs font-medium text-ink">
                  Aplicar la misma forma de pago a todas las filas
                  <select
                    value=""
                    onChange={(e) => aplicarATodas('pago', e.target.value)}
                    className="mt-1 w-full rounded-control border border-border bg-surface text-ink px-2 py-1 text-xs
                      focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                  >
                    <option value="">Elegir forma de pago…</option>
                    {FORMAS_PAGO.map((fp) => (
                      <option key={fp.value} value={fp.value}>
                        {fp.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-surface">
                  <tr className="text-left text-muted">
                    <th className="pb-2 pr-3">Fila</th>
                    <th className="pb-2 pr-3">Fecha</th>
                    <th className="pb-2 pr-3">Tipo</th>
                    <th className="pb-2 pr-3">Documento</th>
                    <th className="pb-2 pr-3">RUT</th>
                    <th className="pb-2 pr-3">Razón Social</th>
                    <th className="pb-2 pr-3">Cuenta</th>
                    <th className="pb-2 pr-3">Forma de pago</th>
                    <th className="pb-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {resultado.filas.map((f) => (
                    <tr
                      key={f.filaExcel}
                      className={`border-t border-border ${!f.valido ? 'bg-warning/[0.08] text-warning' : 'text-ink'}`}
                    >
                      <td className="py-1.5 pr-3 text-muted">{f.filaExcel}</td>
                      <td className="py-1.5 pr-3">{f.fecha ?? `⚠️ ${f.motivo}`}</td>
                      <td className="py-1.5 pr-3 capitalize">{f.tipo ?? '—'}</td>
                      <td className="py-1.5 pr-3">{TIPOS_DOC.find((t) => t.value === f.tipoDoc)?.label}</td>
                      <td className="py-1.5 pr-3">{f.rut ?? '—'}</td>
                      <td className="py-1.5 pr-3">{f.razonSocial ?? '—'}</td>
                      <td className="py-1.5 pr-3">
                        {f.valido && (
                          <select
                            aria-label={`Cuenta de la fila ${f.filaExcel}`}
                            value={cuentaPorFila[f.filaExcel] ?? ''}
                            onChange={(e) => setCuentaPorFila((p) => ({ ...p, [f.filaExcel]: e.target.value }))}
                            className="w-40 rounded-control border border-border bg-surface text-ink px-2 py-1 text-xs
                      focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                          >
                            <option value="">Elegir…</option>
                            {opcionesCuenta(f.tipo)}
                          </select>
                        )}
                      </td>
                      <td className="py-1.5 pr-3">
                        {f.valido && (
                          <select
                            aria-label={`Forma de pago de la fila ${f.filaExcel}`}
                            value={pagoPorFila[f.filaExcel] ?? ''}
                            onChange={(e) => setPagoPorFila((p) => ({ ...p, [f.filaExcel]: e.target.value as FormaPago }))}
                            className="w-36 rounded-control border border-border bg-surface text-ink px-2 py-1 text-xs
                      focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                          >
                            <option value="">Elegir…</option>
                            {FORMAS_PAGO.map((fp) => (
                              <option key={fp.value} value={fp.value}>
                                {fp.label}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="py-1.5 text-right tabular-nums">{formatCLP(f.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-card border border-border bg-background p-4 text-sm text-muted">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Al importar, estos documentos se guardan en el Libro de Compras y Ventas y se genera automáticamente
              el asiento contable de cada uno: el gasto o ingreso que elegiste, el IVA y la forma de pago. Esos
              asientos aparecen en Caja, Diario, Mayor y Balance. Si te equivocas, puedes corregir cada documento
              desde el Libro (se rehace su asiento).
            </span>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => setPaso('subir')}
              className="rounded-control border border-border px-4 py-2 text-sm font-medium text-ink hover:bg-background
                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
            >
              Volver
            </button>
            <button
              onClick={confirmarImportacion}
              disabled={cargando || filasValidas.length === 0 || faltanDatos}
              className="inline-flex items-center gap-2 rounded-control bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50
                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
            >
              {cargando ? 'Importando...' : `Importar ${resultado.filas.filter((f) => f.valido).length} documentos`}
              <CheckCircle2 className="h-4 w-4" />
            </button>
          </div>
          {faltanDatos && filasValidas.length > 0 && (
            <p className="text-xs text-muted">Falta elegir la cuenta y la forma de pago de todas las filas.</p>
          )}
        </div>
      )}

      {paso === 'importando' && (
        <div className="rounded-card border border-border bg-surface p-8 text-center text-muted">
          Importando documentos...
        </div>
      )}

      {paso === 'listo' && resumen && (
        <div className="rounded-card border border-success/25 bg-success/[0.08] p-6 text-center">
          <CheckCircle2 className="mx-auto mb-3 h-8 w-8 text-success" />
          <p className="font-medium text-ink">
            Se importaron {resumen.importados} documentos
            {resumen.omitidos > 0 && ` (${resumen.omitidos} omitidos)`}.
          </p>
          <p className="mt-2 text-sm text-muted">
            Ya están en el Libro de Compras y Ventas, con su asiento contable en Caja, Diario, Mayor y Balance.
            Revisa el libro del mes para comprobar los montos.
          </p>
          <button
            onClick={() => {
              setPaso('subir')
              setArchivo(null)
              setResultado(null)
              setResumen(null)
            }}
            className="mt-4 text-sm font-medium text-brand hover:underline
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          >
            Importar otro archivo
          </button>
        </div>
      )}
    </div>
  )
}
