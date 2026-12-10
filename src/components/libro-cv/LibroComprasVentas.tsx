'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { AlertTriangle, Plus, Loader2, Pencil, Search, X } from 'lucide-react'
import { formatCLP, MESES, mensajeErrorGuardado } from '@/lib/utils'
import { TASA_IVA, TIPOS_DOC, FORMAS_PAGO, RETENCION_HONORARIOS_DEFECTO, sumarTotales } from '@/lib/iva'
import { contabilizarDocumentos, contabilizarPendientes } from '@/lib/contabilizar'
import ExportButtons from '@/components/ExportButtons'
import type { DocumentoCV, FormaPago, PlanCuenta, TipoDocumentoCV } from '@/types'

const FORM_VACIO = {
  tipo: 'venta' as 'compra' | 'venta',
  tipo_doc: 'factura' as TipoDocumentoCV,
  fecha: '',
  folio: '',
  rut_contraparte: '',
  razon_social_contraparte: '',
  neto: '',
  exento: '',
  iva: '',
  total: '',
  retencion: '',
  cuenta_id: '',
  forma_pago: '' as FormaPago | '',
}

/** Boleta de honorarios: sin IVA. Monto (bruto) − retención = total (líquido). La retención se sugiere con la tasa por defecto. */
function calcularHonorarios(monto: string, retencion: string, recalcularRetencion: boolean) {
  const bruto = Number(monto) || 0
  const ret = recalcularRetencion ? Math.round((bruto * RETENCION_HONORARIOS_DEFECTO) / 100) : Number(retencion) || 0
  return {
    exento: monto,
    retencion: recalcularRetencion ? String(ret) : retencion,
    total: String(bruto - ret),
  }
}

function nombreCuenta(cuentas: PlanCuenta[], id: string | null): string {
  const c = cuentas.find((x) => x.id === id)
  return c ? `${c.codigo} ${c.nombre}` : '—'
}

export default function LibroComprasVentas({
  empresaId,
  periodoId,
  anio,
  documentos,
  cuentas,
  mesInicial,
  mesesDeclarados = [],
  tasaIva = TASA_IVA,
}: {
  empresaId: string
  periodoId: string
  anio: number
  documentos: DocumentoCV[]
  cuentas: PlanCuenta[]
  mesInicial: number
  mesesDeclarados?: number[]
  /** Tasa de IVA como fracción (0.19); viene de los parámetros tributarios. */
  tasaIva?: number
}) {
  const router = useRouter()
  const supabase = createClient()
  const [mes, setMes] = useState(mesInicial)
  const [showForm, setShowForm] = useState<'compra' | 'venta' | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState(FORM_VACIO)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [contabilizando, setContabilizando] = useState(false)
  const [avisoConta, setAvisoConta] = useState<string | null>(null)
  const sinCuenta = documentos.filter((d) => !d.cuenta_id || !d.forma_pago).length

  async function contabilizar() {
    if (
      !confirm(
        'Se generará el asiento contable de los documentos que aún no lo tienen (solo los que ya tienen cuenta y forma de pago). ' +
          'Los documentos que ya están contabilizados no se tocan.\n\n¿Continuar?'
      )
    )
      return
    setContabilizando(true)
    setAvisoConta(null)
    try {
      const n = await contabilizarPendientes(supabase, periodoId, documentos)
      setAvisoConta(
        n === 0
          ? 'No hay documentos pendientes de contabilizar.'
          : `Se contabilizaron ${n} documento${n === 1 ? '' : 's'}.`
      )
      router.refresh()
    } catch (e) {
      setAvisoConta(mensajeErrorGuardado(e as { code?: string }, 'No se pudo contabilizar. Inténtalo de nuevo.'))
    } finally {
      setContabilizando(false)
    }
  }

  const delMes = useMemo(() => documentos.filter((d) => d.mes === mes), [documentos, mes])

  const terminoBusqueda = busqueda.trim().toLowerCase()
  function coincide(d: DocumentoCV): boolean {
    if (!terminoBusqueda) return true
    return (
      (d.rut_contraparte?.toLowerCase().includes(terminoBusqueda) ?? false) ||
      (d.razon_social_contraparte?.toLowerCase().includes(terminoBusqueda) ?? false) ||
      (d.folio?.toLowerCase().includes(terminoBusqueda) ?? false)
    )
  }

  const compras = useMemo(
    () => delMes.filter((d) => d.tipo === 'compra').sort((a, b) => a.fecha.localeCompare(b.fecha)),
    [delMes]
  )
  const ventas = useMemo(
    () => delMes.filter((d) => d.tipo === 'venta').sort((a, b) => a.fecha.localeCompare(b.fecha)),
    [delMes]
  )
  const comprasFiltradas = useMemo(() => compras.filter(coincide), [compras, terminoBusqueda])
  const ventasFiltradas = useMemo(() => ventas.filter(coincide), [ventas, terminoBusqueda])
  const totalesCompras = useMemo(() => sumarTotales(compras), [compras])
  const totalesVentas = useMemo(() => sumarTotales(ventas), [ventas])

  // El formulario se abre al final de su sección, debajo de la tabla: con muchos documentos queda fuera
  // de pantalla y "Editar" parece no hacer nada. Al abrirlo (o al cambiar de documento) lo llevamos a la vista.
  useEffect(() => {
    if (!showForm) return
    const id = requestAnimationFrame(() => {
      const el = document.getElementById('form-documento-cv')
      if (!el) return
      const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      el.scrollIntoView({ behavior: reducir ? 'auto' : 'smooth', block: 'center' })
      el.querySelector<HTMLElement>('select, input')?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(id)
  }, [showForm, editandoId])

  function abrirForm(tipo: 'compra' | 'venta') {
    setForm({ ...FORM_VACIO, tipo, fecha: `${anio}-${String(mes).padStart(2, '0')}-01` })
    setEditandoId(null)
    setShowForm(tipo)
    setError(null)
  }

  function editarDoc(doc: DocumentoCV) {
    setForm({
      tipo: doc.tipo,
      tipo_doc: doc.tipo_doc,
      fecha: doc.fecha,
      folio: doc.folio ?? '',
      rut_contraparte: doc.rut_contraparte ?? '',
      razon_social_contraparte: doc.razon_social_contraparte ?? '',
      neto: String(doc.neto || ''),
      exento: String(doc.exento || ''),
      iva: String(doc.iva || ''),
      total: String(doc.total || ''),
      retencion: String(doc.retencion || ''),
      cuenta_id: doc.cuenta_id ?? '',
      forma_pago: doc.forma_pago ?? '',
    })
    setEditandoId(doc.id)
    setShowForm(doc.tipo)
    setError(null)
  }

  function cerrarForm() {
    setShowForm(null)
    setEditandoId(null)
    setForm(FORM_VACIO)
    setError(null)
  }

  function onCambiaNeto(valor: string) {
    const neto = Number(valor) || 0
    const esExenta = form.tipo_doc === 'factura_exenta' || form.tipo_doc === 'boleta_honorarios'
    const iva = esExenta ? 0 : Math.round(neto * tasaIva)
    const exento = esExenta ? neto : Number(form.exento) || 0
    const netoFinal = esExenta ? 0 : neto
    const total = netoFinal + exento + iva
    setForm((f) => ({
      ...f,
      neto: valor,
      iva: String(iva),
      total: String(total),
    }))
  }

  function onCambiaTipoDoc(tipoDoc: TipoDocumentoCV) {
    setForm((f) =>
      tipoDoc === 'boleta_honorarios'
        ? { ...f, tipo_doc: tipoDoc, neto: '', iva: '', ...calcularHonorarios(f.exento, f.retencion, false) }
        : { ...f, tipo_doc: tipoDoc }
    )
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!form.fecha) {
      setError('Ingresa la fecha del documento')
      return
    }
    if (!form.cuenta_id || !form.forma_pago) {
      setError('Elige la cuenta y la forma de pago del documento')
      return
    }
    const neto = Number(form.neto) || 0
    const exento = Number(form.exento) || 0
    const iva = Number(form.iva) || 0
    const esHonorarios = form.tipo_doc === 'boleta_honorarios'
    const retencion = esHonorarios ? Number(form.retencion) || 0 : 0
    if (esHonorarios && retencion > exento) {
      setError('La retención no puede ser mayor que el monto de la boleta')
      return
    }
    const total = esHonorarios ? exento - retencion : form.total ? Number(form.total) : neto + exento + iva
    const fechaMes = Number(form.fecha.split('-')[1])
    if (mesesDeclarados.includes(fechaMes) && !confirm('Este mes tiene el F29 declarado. Cambiar datos de este mes puede dejar el IVA distinto a lo que presentaste al SII.\n\n¿Quieres continuar de todas formas?')) return

    const datos = {
      tipo: form.tipo,
      tipo_doc: form.tipo_doc,
      fecha: form.fecha,
      mes: fechaMes,
      folio: form.folio.trim() || null,
      rut_contraparte: form.rut_contraparte.trim() || null,
      razon_social_contraparte: form.razon_social_contraparte.trim() || null,
      neto: esHonorarios ? 0 : neto,
      exento,
      iva: esHonorarios ? 0 : iva,
      total,
      // Solo se envía en honorarios: así el resto de los documentos no depende de la columna nueva.
      ...(esHonorarios ? { retencion } : {}),
      cuenta_id: form.cuenta_id,
      forma_pago: form.forma_pago,
    }

    setLoading(true)
    const { data: guardado, error: err } = editandoId
      ? await supabase.from('documentos_cv').update(datos).eq('id', editandoId).select('*').single()
      : await supabase
          .from('documentos_cv')
          .insert({ ...datos, empresa_id: empresaId, periodo_id: periodoId })
          .select('*')
          .single()
    if (err) {
      setLoading(false)
      setError(mensajeErrorGuardado(err, err.message))
      return
    }
    try {
      await contabilizarDocumentos(supabase, [guardado as DocumentoCV])
    } catch (e) {
      setLoading(false)
      setError(
        mensajeErrorGuardado(
          e as { code?: string },
          'El documento se guardó, pero no se pudo generar su asiento contable. Usa "Contabilizar documentos" para reintentar.'
        )
      )
      router.refresh()
      return
    }
    setLoading(false)
    setMes(fechaMes)
    cerrarForm()
    router.refresh()
  }

  function filaExport(docs: DocumentoCV[]) {
    return docs.map((d) => [
      d.fecha,
      TIPOS_DOC.find((t) => t.value === d.tipo_doc)?.label ?? d.tipo_doc,
      d.folio ?? '',
      d.rut_contraparte ?? '',
      d.razon_social_contraparte ?? '',
      nombreCuenta(cuentas, d.cuenta_id),
      FORMAS_PAGO.find((f) => f.value === d.forma_pago)?.label ?? '',
      d.neto,
      d.exento,
      d.iva,
      d.total,
    ])
  }

  return (
    <div className="space-y-6">
      {/* Selector de mes */}
      <div className="flex flex-wrap gap-1.5 print:hidden">
        {MESES.map((nombre, i) => {
          const numero = i + 1
          const tieneDatos = documentos.some((d) => d.mes === numero)
          return (
            <button
              key={numero}
              onClick={() => setMes(numero)}
              className={`px-3 py-1.5 rounded-control text-xs transition-colors
                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)] ${
                mes === numero
                  ? 'bg-brand text-white font-medium'
                  : tieneDatos
                    ? 'bg-surface border border-border text-ink font-medium hover:bg-background'
                    : 'bg-surface border border-border text-muted hover:bg-background'
              }`}
            >
              {nombre.slice(0, 3)}
            </button>
          )
        })}
      </div>

      {mesesDeclarados.includes(mes) && (
        <div className="flex items-start gap-2 rounded-card border border-warning/25 bg-warning/[0.08] p-3 text-sm text-warning print:hidden">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            El F29 de {MESES[mes - 1]} ya fue marcado como declarado. Agregar o cambiar documentos de este mes puede dejar el
            IVA distinto a lo presentado al SII.
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 print:hidden text-sm">
        <button
          onClick={contabilizar}
          disabled={contabilizando}
          className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink
            hover:bg-background transition-colors disabled:opacity-60
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
        >
          {contabilizando && <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />}
          Contabilizar documentos
        </button>
        <span className="text-xs text-muted">
          {avisoConta ??
            (sinCuenta > 0
              ? `${sinCuenta} documento${sinCuenta === 1 ? '' : 's'} sin cuenta o forma de pago: edítalos para que pasen a Caja, Diario y Balance.`
              : 'Los documentos pasan solos a Caja, Diario, Mayor y Balance.')}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-muted">
          {MESES[mes - 1]} {anio}
        </h2>
        <div className="relative print:hidden">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por RUT, razón social o folio..."
            className="w-64 rounded-control border border-border bg-surface py-1.5 pl-8 pr-7 text-sm text-ink placeholder:text-muted
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          />
          {busqueda && (
            <button
              onClick={() => setBusqueda('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <ExportButtons
          filename={`libro-compras-ventas-${anio}-${mes}`}
          sheetName="Libro CV"
          data={[
            ['Tipo', 'Fecha', 'Documento', 'Folio', 'RUT', 'Razón Social', 'Cuenta', 'Forma de pago', 'Neto', 'Exento', 'IVA', 'Total'],
            ...ventas.map((d) => ['Venta', ...filaExport([d])[0]]),
            ['Venta', '', '', '', '', 'Total Ventas', '', '', totalesVentas.neto, totalesVentas.exento, totalesVentas.iva, totalesVentas.total],
            ...compras.map((d) => ['Compra', ...filaExport([d])[0]]),
            ['Compra', '', '', '', '', 'Total Compras', '', '', totalesCompras.neto, totalesCompras.exento, totalesCompras.iva, totalesCompras.total],
          ]}
        />
      </div>

      {/* Ventas */}
      <Seccion
        titulo="Ventas"
        docs={ventasFiltradas}
        cuentas={cuentas}
        totales={totalesVentas}
        totalesSonDeTodoElMes={ventasFiltradas.length !== ventas.length}
        onAgregar={() => abrirForm('venta')}
        onEditar={editarDoc}
        editandoId={editandoId}
      />

      {showForm === 'venta' && (
        <FormDocumento
          form={form}
          loading={loading}
          error={error}
          editando={!!editandoId}
          onCambiaNeto={onCambiaNeto}
          onCambiaTipoDoc={onCambiaTipoDoc}
          setForm={setForm}
          cuentas={cuentas}
          onSubmit={guardar}
          onCancelar={cerrarForm}
        />
      )}

      {/* Compras */}
      <Seccion
        titulo="Compras"
        docs={comprasFiltradas}
        cuentas={cuentas}
        totales={totalesCompras}
        totalesSonDeTodoElMes={comprasFiltradas.length !== compras.length}
        onAgregar={() => abrirForm('compra')}
        onEditar={editarDoc}
        editandoId={editandoId}
      />

      {showForm === 'compra' && (
        <FormDocumento
          form={form}
          loading={loading}
          error={error}
          editando={!!editandoId}
          onCambiaNeto={onCambiaNeto}
          onCambiaTipoDoc={onCambiaTipoDoc}
          setForm={setForm}
          cuentas={cuentas}
          onSubmit={guardar}
          onCancelar={cerrarForm}
        />
      )}
    </div>
  )
}

function Seccion({
  titulo,
  docs,
  cuentas,
  totales,
  totalesSonDeTodoElMes,
  onAgregar,
  onEditar,
  editandoId,
}: {
  titulo: string
  docs: DocumentoCV[]
  cuentas: PlanCuenta[]
  totales: ReturnType<typeof sumarTotales>
  totalesSonDeTodoElMes?: boolean
  onAgregar: () => void
  onEditar: (doc: DocumentoCV) => void
  editandoId: string | null
}) {
  return (
    <div className="bg-surface rounded-card border border-border overflow-hidden">
      <div className="px-5 py-4 border-b border-border flex items-center justify-between">
        <h2 className="font-semibold text-ink text-sm">{titulo}</h2>
        <button
          onClick={onAgregar}
          className="inline-flex items-center gap-1.5 rounded-control bg-brand px-3 py-1.5 text-xs font-medium text-white
            hover:bg-brand-hover active:bg-brand-hover transition-colors print:hidden
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
        >
          <Plus className="h-3.5 w-3.5" />
          Agregar documento
        </button>
      </div>
      {docs.length === 0 ? (
        <p className="text-muted text-sm px-5 py-6">
          {totalesSonDeTodoElMes
            ? 'Ningún documento coincide con la búsqueda'
            : 'Sin documentos registrados este mes'}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted text-xs border-b border-border">
                <th className="px-5 py-2 font-medium">Fecha</th>
                <th className="px-3 py-2 font-medium">Documento</th>
                <th className="px-3 py-2 font-medium">Folio</th>
                <th className="px-3 py-2 font-medium">RUT / Razón Social</th>
                <th className="px-3 py-2 font-medium">Cuenta</th>
                <th className="px-3 py-2 font-medium">Forma de pago</th>
                <th className="px-3 py-2 font-medium text-right">Neto</th>
                <th className="px-3 py-2 font-medium text-right">Exento</th>
                <th className="px-3 py-2 font-medium text-right">IVA</th>
                <th className="px-3 py-2 font-medium text-right">Total</th>
                <th className="px-5 py-2 font-medium text-right print:hidden"></th>
              </tr>
            </thead>
            <tbody>
              {docs.map((d) => {
                const esCredito = d.tipo_doc === 'nota_credito'
                return (
                  <tr
                    key={d.id}
                    className={`border-b border-border last:border-0 transition-colors ${
                      editandoId === d.id ? 'bg-brand/[0.05]' : ''
                    }`}
                  >
                    <td className="px-5 py-2.5 text-ink whitespace-nowrap tabular-nums">{d.fecha}</td>
                    <td className="px-3 py-2.5 text-ink">
                      {TIPOS_DOC.find((t) => t.value === d.tipo_doc)?.label}
                    </td>
                    <td className="px-3 py-2.5 text-muted tabular-nums">{d.folio || '—'}</td>
                    <td className="px-3 py-2.5 text-ink">
                      {d.rut_contraparte || '—'}
                      {d.razon_social_contraparte && (
                        <span className="text-muted"> · {d.razon_social_contraparte}</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-ink">{nombreCuenta(cuentas, d.cuenta_id)}</td>
                    <td className="px-3 py-2.5 text-ink">
                      {FORMAS_PAGO.find((f) => f.value === d.forma_pago)?.label ?? '—'}
                    </td>
                    <td className={`px-3 py-2.5 text-right tabular-nums ${esCredito ? 'text-danger' : 'text-ink'}`}>
                      {esCredito && '-'}
                      {formatCLP(d.neto)}
                    </td>
                    <td className={`px-3 py-2.5 text-right tabular-nums ${esCredito ? 'text-danger' : 'text-ink'}`}>
                      {esCredito && '-'}
                      {formatCLP(d.exento)}
                    </td>
                    <td className={`px-3 py-2.5 text-right tabular-nums ${esCredito ? 'text-danger' : 'text-ink'}`}>
                      {esCredito && '-'}
                      {formatCLP(d.iva)}
                    </td>
                    <td className={`px-3 py-2.5 text-right font-medium tabular-nums ${esCredito ? 'text-danger' : 'text-ink'}`}>
                      {esCredito && '-'}
                      {formatCLP(d.total)}
                    </td>
                    <td className="px-5 py-2.5 text-right print:hidden">
                      <button
                        onClick={() => onEditar(d)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-brand
                          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                        title="Editar documento"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Editar
                      </button>
                    </td>
                  </tr>
                )
              })}
              <tr className="bg-background">
                <td className="px-5 py-2.5 font-semibold text-ink" colSpan={6}>
                  Total {titulo}
                  {totalesSonDeTodoElMes && (
                    <span className="ml-1.5 font-normal text-muted">(mes completo, sin filtro)</span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-right font-semibold text-ink tabular-nums">{formatCLP(totales.neto)}</td>
                <td className="px-3 py-2.5 text-right font-semibold text-ink tabular-nums">{formatCLP(totales.exento)}</td>
                <td className="px-3 py-2.5 text-right font-semibold text-ink tabular-nums">{formatCLP(totales.iva)}</td>
                <td className="px-3 py-2.5 text-right font-semibold text-ink tabular-nums">{formatCLP(totales.total)}</td>
                <td className="print:hidden"></td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function FormDocumento({
  form,
  loading,
  error,
  editando,
  onCambiaNeto,
  onCambiaTipoDoc,
  setForm,
  cuentas,
  onSubmit,
  onCancelar,
}: {
  form: typeof FORM_VACIO
  loading: boolean
  error: string | null
  editando: boolean
  onCambiaNeto: (v: string) => void
  onCambiaTipoDoc: (t: TipoDocumentoCV) => void
  setForm: React.Dispatch<React.SetStateAction<typeof FORM_VACIO>>
  cuentas: PlanCuenta[]
  onSubmit: (e: React.FormEvent) => void
  onCancelar: () => void
}) {
  const esHonorarios = form.tipo_doc === 'boleta_honorarios'
  const esExenta = form.tipo_doc === 'factura_exenta' || esHonorarios
  const inputCls =
    'rounded-control border border-border bg-surface text-ink px-2 py-1.5 text-sm transition-colors ' +
    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]'
  const labelCls = 'mb-1 block text-xs font-medium text-muted'
  return (
    <form
      id="form-documento-cv"
      onSubmit={onSubmit}
      className="rounded-card border border-border bg-surface p-4 space-y-3 print:hidden"
    >
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className={labelCls}>Tipo documento</label>
          <select
            value={form.tipo_doc}
            onChange={(e) => onCambiaTipoDoc(e.target.value as TipoDocumentoCV)}
            className={inputCls}
          >
            {TIPOS_DOC.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Fecha</label>
          <input
            type="date"
            value={form.fecha}
            onChange={(e) => setForm((f) => ({ ...f, fecha: e.target.value }))}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Folio</label>
          <input
            value={form.folio}
            onChange={(e) => setForm((f) => ({ ...f, folio: e.target.value }))}
            className={`w-24 ${inputCls}`}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className={labelCls}>RUT contraparte</label>
          <input
            value={form.rut_contraparte}
            onChange={(e) => setForm((f) => ({ ...f, rut_contraparte: e.target.value }))}
            className={`w-32 ${inputCls} placeholder:text-muted`}
            placeholder="12.345.678-9"
          />
        </div>
        <div className="flex-1 min-w-[160px]">
          <label className={labelCls}>Razón social</label>
          <input
            value={form.razon_social_contraparte}
            onChange={(e) => setForm((f) => ({ ...f, razon_social_contraparte: e.target.value }))}
            className={`w-full ${inputCls}`}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[200px]">
          <label className={labelCls}>Cuenta</label>
          <select
            value={form.cuenta_id}
            onChange={(e) => setForm((f) => ({ ...f, cuenta_id: e.target.value }))}
            className={`w-full ${inputCls}`}
          >
            <option value="">Elegir cuenta…</option>
            {cuentas.filter((c) => c.activa || c.id === form.cuenta_id).map((c) => (
              <option key={c.id} value={c.id}>
                {c.codigo} {c.nombre}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Forma de pago</label>
          <select
            value={form.forma_pago}
            onChange={(e) => setForm((f) => ({ ...f, forma_pago: e.target.value as FormaPago }))}
            className={inputCls}
          >
            <option value="">Elegir…</option>
            {FORMAS_PAGO.map((fp) => (
              <option key={fp.value} value={fp.value}>
                {fp.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className={labelCls}>
            {esHonorarios ? 'Monto' : esExenta ? 'Monto exento' : 'Neto'}
          </label>
          <input
            type="number"
            value={esExenta ? form.exento : form.neto}
            onChange={(e) =>
              esHonorarios
                ? setForm((f) => ({ ...f, ...calcularHonorarios(e.target.value, f.retencion, true) }))
                : esExenta
                  ? setForm((f) => ({ ...f, exento: e.target.value, total: String((Number(e.target.value) || 0)) }))
                  : onCambiaNeto(e.target.value)
            }
            className={`w-32 ${inputCls} tabular-nums`}
          />
        </div>
        {esHonorarios ? (
          <div>
            <label className={labelCls}>Retención</label>
            <input
              type="number"
              value={form.retencion}
              onChange={(e) => setForm((f) => ({ ...f, ...calcularHonorarios(f.exento, e.target.value, false) }))}
              className={`w-28 ${inputCls} tabular-nums`}
            />
          </div>
        ) : (
          <div>
            <label className={labelCls}>IVA</label>
            <input
              type="number"
              value={form.iva}
              disabled={esExenta}
              onChange={(e) => setForm((f) => ({ ...f, iva: e.target.value }))}
              className={`w-28 ${inputCls} tabular-nums disabled:bg-background disabled:text-muted`}
            />
          </div>
        )}
        <div>
          <label className={labelCls}>Total{esHonorarios ? ' (líquido)' : ''}</label>
          <input
            type="number"
            value={form.total}
            readOnly={esHonorarios}
            onChange={(e) => setForm((f) => ({ ...f, total: e.target.value }))}
            className={`w-32 ${inputCls} tabular-nums read-only:bg-background`}
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-control bg-brand px-4 py-1.5 text-sm font-medium text-white
            hover:bg-brand-hover active:bg-brand-hover transition-colors disabled:opacity-50
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : editando ? 'Guardar cambios' : 'Guardar'}
        </button>
        <button
          type="button"
          onClick={onCancelar}
          className="text-sm text-muted hover:text-ink
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
        >
          Cancelar
        </button>
      </div>
      <p className="text-xs text-muted">
        {esHonorarios
          ? `Boleta de honorarios: no lleva IVA. La retención se sugiere con ${RETENCION_HONORARIOS_DEFECTO} % del monto (verifica la tasa vigente en sii.cl) y puedes cambiarla. El total es lo que se paga a la persona.`
          : editando
          ? 'Al guardar los cambios se rehace el asiento contable de este documento en Caja, Diario, Mayor y Balance, y se actualiza el IVA del F29.'
          : 'Al guardar, el documento se suma al IVA del F29 y se genera su asiento contable en Caja, Diario, Mayor y Balance.'}
      </p>
      {error && <p className="text-xs text-danger">{error}</p>}
    </form>
  )
}
