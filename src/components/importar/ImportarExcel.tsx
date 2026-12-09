'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { formatCLP, mensajeErrorGuardado } from '@/lib/utils'
import {
  leerHojas,
  parsearHojaCaja,
  type ResultadoParseo,
} from '@/lib/excelImport'
import type { PlanCuenta } from '@/types'
import { Upload, FileSpreadsheet, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react'

type Paso = 'subir' | 'mapear' | 'confirmando' | 'listo'

/** Heurística simple para sugerir el tipo de cuenta según el nombre de la categoría del Excel */
function adivinarTipo(nombre: string): PlanCuenta['tipo'] {
  const n = nombre.toUpperCase()
  const activo = ['CAJA', 'BANCO', 'MERCADER', 'VEHICULO', 'MAQUINARIA', 'ENVASE', 'TESOR', 'EXISTENCIA', 'CLIENTE', 'SUCURSAL']
  const pasivo = ['PRESTAMO', 'CAPITAL', 'PROVEEDOR', 'ACREEDOR', 'A.F.P', 'AFP', 'I.N.P', 'INP', 'LEYES SOCIALES', 'RTE.', 'RETENC', 'PATENTE', 'IVA']
  if (activo.some((k) => n.includes(k))) return 'activo'
  if (pasivo.some((k) => n.includes(k))) return 'pasivo'
  return 'resultado'
}

export default function ImportarExcel({
  empresaId,
  periodoId,
  anio,
  cuentasExistentes,
}: {
  empresaId: string
  periodoId: string
  anio: number
  cuentasExistentes: PlanCuenta[]
}) {
  const router = useRouter()
  const supabase = createClient()

  const [paso, setPaso] = useState<Paso>('subir')
  const [archivo, setArchivo] = useState<File | null>(null)
  const [hojas, setHojas] = useState<string[]>([])
  const [hojaSeleccionada, setHojaSeleccionada] = useState('')
  const [resultado, setResultado] = useState<ResultadoParseo | null>(null)
  // nombre de categoria del excel -> id de cuenta existente, o '' para crear nueva
  const [mapeo, setMapeo] = useState<Record<string, string>>({})
  // nombre de categoria -> tipo de cuenta a crear (solo aplica cuando mapeo[cat] === '')
  const [tipoPorCategoria, setTipoPorCategoria] = useState<Record<string, PlanCuenta['tipo']>>({})
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [resumenImport, setResumenImport] = useState<{ movimientos: number; cuentasCreadas: number } | null>(null)
  const [advertenciaDuplicados, setAdvertenciaDuplicados] = useState<{ coincidencias: number; total: number } | null>(null)

  async function onArchivoSeleccionado(f: File) {
    setError(null)
    setArchivo(f)
    try {
      const nombres = await leerHojas(f)
      setHojas(nombres)
      // preseleccionar una hoja que parezca de caja americano
      const candidata = nombres.find((n) => /^C_A_|CAJA/i.test(n)) ?? nombres[0]
      setHojaSeleccionada(candidata)
    } catch {
      setError('No se pudo leer el archivo. Verifica que sea un .xlsx o .xlsm válido.')
    }
  }

  async function analizarHoja() {
    if (!archivo || !hojaSeleccionada) return
    setError(null)
    setCargando(true)
    try {
      const res = await parsearHojaCaja(archivo, hojaSeleccionada, anio)
      if (res.categorias.length === 0 || res.filas.length === 0) {
        setError(
          'No se detectaron movimientos con montos en esta hoja. Prueba con otra hoja del archivo.'
        )
        setCargando(false)
        return
      }
      setResultado(res)
      // mapeo inicial: buscar coincidencia por nombre con cuentas existentes
      const inicial: Record<string, string> = {}
      const tiposIniciales: Record<string, PlanCuenta['tipo']> = {}
      for (const cat of res.categorias) {
        const match = cuentasExistentes.find(
          (c) => c.nombre.trim().toUpperCase() === cat.nombre.trim().toUpperCase()
        )
        inicial[cat.nombre] = match ? match.id : ''
        tiposIniciales[cat.nombre] = adivinarTipo(cat.nombre)
      }
      setMapeo(inicial)
      setTipoPorCategoria(tiposIniciales)
      setPaso('mapear')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al analizar la hoja')
    } finally {
      setCargando(false)
    }
  }

  /** Cuenta cuántas de las filas a importar ya parecen existir en este período
   *  (misma fecha + detalle + debe + haber), para avisar antes de duplicar. */
  async function contarPosiblesDuplicados(): Promise<number> {
    if (!resultado) return 0
    const { data: existentes } = await supabase
      .from('movimientos')
      .select('fecha, detalle, debe, haber')
      .eq('periodo_id', periodoId)

    if (!existentes || existentes.length === 0) return 0

    const clavesExistentes = new Set(
      existentes.map((m) => `${m.fecha}|${(m.detalle || '').trim()}|${m.debe || 0}|${m.haber || 0}`)
    )

    let coincidencias = 0
    for (const fila of resultado.filas) {
      if (!fila.fecha) continue
      for (const montos of Object.values(fila.montos)) {
        if (montos.debe === 0 && montos.haber === 0) continue
        const clave = `${fila.fecha}|${(fila.detalle || '').trim()}|${montos.debe}|${montos.haber}`
        if (clavesExistentes.has(clave)) coincidencias++
      }
    }
    return coincidencias
  }

  function contarTotalFilasAImportar(): number {
    if (!resultado) return 0
    let total = 0
    for (const fila of resultado.filas) {
      if (!fila.fecha) continue
      for (const montos of Object.values(fila.montos)) {
        if (montos.debe === 0 && montos.haber === 0) continue
        total++
      }
    }
    return total
  }

  async function onClickConfirmar() {
    setError(null)
    setCargando(true)
    const coincidencias = await contarPosiblesDuplicados()
    setCargando(false)
    if (coincidencias > 0) {
      setAdvertenciaDuplicados({ coincidencias, total: contarTotalFilasAImportar() })
      return
    }
    confirmarImportacion()
  }

  async function confirmarImportacion() {
    if (!resultado) return
    setAdvertenciaDuplicados(null)
    setCargando(true)
    setError(null)
    setPaso('confirmando')
    try {
      // 1. crear las cuentas nuevas que hagan falta (mapeo === '')
      const nombreACuentaId = new Map<string, string>()
      for (const cat of resultado.categorias) {
        const idExistente = mapeo[cat.nombre]
        if (idExistente) {
          nombreACuentaId.set(cat.nombre, idExistente)
        }
      }
      const categoriasNuevas = resultado.categorias.filter((c) => !mapeo[c.nombre])
      let cuentasCreadas = 0

      if (categoriasNuevas.length > 0) {
        // calcular siguiente código disponible (simple: 300 en adelante para cuentas importadas)
        const codigosExistentes = new Set(cuentasExistentes.map((c) => c.codigo))
        let siguienteCodigo = 300
        const nuevasRows = categoriasNuevas.map((cat) => {
          while (codigosExistentes.has(String(siguienteCodigo))) siguienteCodigo++
          const codigo = String(siguienteCodigo)
          codigosExistentes.add(codigo)
          siguienteCodigo++
          return {
            empresa_id: empresaId,
            codigo,
            nombre: cat.nombre,
            tipo: tipoPorCategoria[cat.nombre] ?? ('resultado' as const),
            activa: true,
          }
        })
        const { data: insertadas, error: errCuentas } = await supabase
          .from('plan_cuentas')
          .insert(nuevasRows)
          .select()
        if (errCuentas) throw errCuentas
        for (const row of insertadas ?? []) {
          nombreACuentaId.set(row.nombre, row.id)
        }
        cuentasCreadas = nuevasRows.length
      }

      // 2. construir los movimientos
      const movimientosAInsertar: Array<{
        periodo_id: string
        empresa_id: string
        fecha: string
        mes: number
        n_comprobante: string | null
        detalle: string
        cuenta_id: string
        debe: number
        haber: number
      }> = []

      for (const fila of resultado.filas) {
        if (!fila.fecha) continue // sin fecha resoluble, se omite
        const mes = Number(fila.fecha.slice(5, 7))
        for (const [catNombre, montos] of Object.entries(fila.montos)) {
          const cuentaId = nombreACuentaId.get(catNombre)
          if (!cuentaId) continue
          if (montos.debe === 0 && montos.haber === 0) continue
          movimientosAInsertar.push({
            periodo_id: periodoId,
            empresa_id: empresaId,
            fecha: fila.fecha,
            mes,
            n_comprobante: fila.nComprobante,
            detalle: fila.detalle || '(importado desde Excel)',
            cuenta_id: cuentaId,
            debe: montos.debe,
            haber: montos.haber,
          })
        }
      }

      if (movimientosAInsertar.length === 0) {
        throw new Error(
          'Ninguna fila tenía una fecha reconocible, no se importó ningún movimiento.'
        )
      }

      // Insertar en lotes de 500 para no exceder límites de la API
      for (let i = 0; i < movimientosAInsertar.length; i += 500) {
        const lote = movimientosAInsertar.slice(i, i + 500)
        const { error: errMov } = await supabase.from('movimientos').insert(lote)
        if (errMov) throw errMov
      }

      setResumenImport({ movimientos: movimientosAInsertar.length, cuentasCreadas })
      setPaso('listo')
      router.refresh()
    } catch (e) {
      const err = e as { code?: string; message?: string }
      setError(mensajeErrorGuardado(err, err instanceof Error ? err.message : 'Error al importar los datos'))
      setPaso('mapear')
    } finally {
      setCargando(false)
    }
  }

  return (
    <div className="max-w-3xl">
      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-control border border-danger/25 bg-danger/[0.08] p-3 text-sm text-danger">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {paso === 'subir' && (
        <div className="rounded-card border border-dashed border-border bg-surface p-8 text-center">
          <Upload className="mx-auto mb-3 h-8 w-8 text-muted" />
          <p className="mb-1 font-medium text-ink">Sube tu archivo Excel</p>
          <p className="mb-4 text-sm text-muted">
            Soporta .xlsx y .xlsm — funciona con el formato de Caja Americano
            (columnas DEBE/HABER por categoría).
          </p>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-control bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover
            focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--color-focus)]">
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
            <div className="mt-6 border-t border-border pt-6 text-left">
              <label className="mb-1 block text-sm font-medium text-ink">
                Archivo: {archivo.name}
              </label>
              <label className="mb-1 mt-3 block text-sm font-medium text-muted">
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
              <button
                onClick={analizarHoja}
                disabled={cargando}
                className="mt-4 inline-flex items-center gap-2 rounded-control bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50
                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
              >
                {cargando ? 'Analizando...' : 'Analizar hoja'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {paso === 'mapear' && resultado && (
        <div className="space-y-4">
          <div className="rounded-card border border-border bg-surface p-4">
            <p className="text-sm text-muted">
              Se detectaron <strong className="text-ink">{resultado.categorias.length}</strong> categorías
              con movimientos y <strong className="text-ink">{resultado.filas.length}</strong> filas de
              datos en la hoja <strong className="text-ink">{resultado.hoja}</strong>.
            </p>
          </div>

          <div className="rounded-card border border-border bg-surface p-4">
            <h3 className="mb-3 text-sm font-semibold text-ink">
              Mapea cada categoría a una cuenta
            </h3>
            <div className="space-y-2">
              {resultado.categorias.map((cat) => (
                <div
                  key={cat.nombre}
                  className="flex items-center justify-between gap-3 rounded-control border border-border px-3 py-2"
                >
                  <div>
                    <p className="text-sm font-medium text-ink">{cat.nombre}</p>
                    <p className="text-xs text-muted">
                      {cat.filasConMonto} fila{cat.filasConMonto !== 1 ? 's' : ''} con monto
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={mapeo[cat.nombre] ?? ''}
                      onChange={(e) =>
                        setMapeo((prev) => ({ ...prev, [cat.nombre]: e.target.value }))
                      }
                      className="w-64 rounded-control border border-border bg-surface text-ink px-2 py-1.5 text-sm
                        focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                    >
                      <option value="">➕ Crear cuenta nueva &quot;{cat.nombre}&quot;</option>
                      {cuentasExistentes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.codigo} · {c.nombre}
                        </option>
                      ))}
                    </select>
                    {!mapeo[cat.nombre] && (
                      <select
                        value={tipoPorCategoria[cat.nombre] ?? 'resultado'}
                        onChange={(e) =>
                          setTipoPorCategoria((prev) => ({
                            ...prev,
                            [cat.nombre]: e.target.value as PlanCuenta['tipo'],
                          }))
                        }
                        className="w-28 rounded-control border border-border bg-surface text-ink px-2 py-1.5 text-sm
                          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                        title="Tipo de la cuenta nueva"
                      >
                        <option value="activo">Activo</option>
                        <option value="pasivo">Pasivo</option>
                        <option value="resultado">Resultado</option>
                        <option value="orden">Orden</option>
                      </select>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-card border border-border bg-surface p-4">
            <h3 className="mb-3 text-sm font-semibold text-ink">
              Vista previa (primeras 5 filas)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-muted">
                    <th className="pb-2 pr-3">Fila</th>
                    <th className="pb-2 pr-3">Fecha</th>
                    <th className="pb-2 pr-3">Detalle</th>
                    <th className="pb-2 pr-3">Categoría</th>
                    <th className="pb-2 pr-3 text-right">Debe</th>
                    <th className="pb-2 text-right">Haber</th>
                  </tr>
                </thead>
                <tbody>
                  {resultado.filas.slice(0, 5).flatMap((f) =>
                    Object.entries(f.montos).map(([cat, m], j) => (
                      <tr key={`${f.filaExcel}-${j}`} className="border-t border-border">
                        <td className="py-1.5 pr-3 text-muted">{f.filaExcel}</td>
                        <td className={`py-1.5 pr-3 ${f.fecha ? 'text-ink' : 'text-warning'}`}>
                          {f.fecha ?? '⚠️ sin fecha'}
                        </td>
                        <td className="py-1.5 pr-3 text-ink">{f.detalle}</td>
                        <td className="py-1.5 pr-3 text-ink">{cat}</td>
                        <td className="py-1.5 pr-3 text-right text-ink tabular-nums">
                          {m.debe ? formatCLP(m.debe) : ''}
                        </td>
                        <td className="py-1.5 text-right text-ink tabular-nums">
                          {m.haber ? formatCLP(m.haber) : ''}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {resultado.filas.some((f) => !f.fecha) && (
              <p className="mt-3 text-xs text-warning">
                ⚠️ Algunas filas no tienen una fecha reconocible y se omitirán al
                importar.
              </p>
            )}
          </div>

          {advertenciaDuplicados && (
            <div className="rounded-control border border-warning/25 bg-warning/[0.08] p-4 text-sm text-warning">
              <p className="font-medium">
                {advertenciaDuplicados.coincidencias} de {advertenciaDuplicados.total} movimientos
                que vas a importar ya existen en este período (misma fecha, detalle y monto).
              </p>
              <p className="mt-1">
                Puede que este archivo ya se haya importado antes. Si continúas, esos movimientos
                quedarán duplicados.
              </p>
              <div className="mt-3 flex gap-3">
                <button
                  onClick={() => setAdvertenciaDuplicados(null)}
                  className="rounded-control border border-warning/40 bg-surface px-3 py-1.5 text-sm font-medium text-warning hover:bg-warning/[0.12]
                    focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                >
                  Revisar de nuevo
                </button>
                <button
                  onClick={confirmarImportacion}
                  className="rounded-control bg-warning px-3 py-1.5 text-sm font-medium text-white hover:opacity-90
                    focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                >
                  Importar de todas formas
                </button>
              </div>
            </div>
          )}

          <div className="flex gap-3">
            <button
              onClick={() => {
                setPaso('subir')
                setAdvertenciaDuplicados(null)
              }}
              className="rounded-control border border-border px-4 py-2 text-sm font-medium text-ink hover:bg-background
                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
            >
              Volver
            </button>
            <button
              onClick={onClickConfirmar}
              disabled={cargando || !!advertenciaDuplicados}
              className="inline-flex items-center gap-2 rounded-control bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50
                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
            >
              {cargando ? 'Revisando...' : 'Confirmar e importar'}
              <CheckCircle2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {paso === 'confirmando' && (
        <div className="rounded-card border border-border bg-surface p-8 text-center text-muted">
          Importando movimientos...
        </div>
      )}

      {paso === 'listo' && resumenImport && (
        <div className="rounded-card border border-success/25 bg-success/[0.08] p-6 text-center">
          <CheckCircle2 className="mx-auto mb-3 h-8 w-8 text-success" />
          <p className="font-medium text-ink">
            Se importaron {resumenImport.movimientos} movimientos
            {resumenImport.cuentasCreadas > 0 &&
              ` y se crearon ${resumenImport.cuentasCreadas} cuentas nuevas`}
            .
          </p>
          <button
            onClick={() => {
              setPaso('subir')
              setArchivo(null)
              setResultado(null)
              setResumenImport(null)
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
