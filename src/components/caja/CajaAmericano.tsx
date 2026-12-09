'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { formatCLP, mensajeErrorGuardado } from '@/lib/utils'
import { Plus, Trash2, Loader2, TrendingUp, TrendingDown, Wallet, X } from 'lucide-react'
import ExportButtons from '@/components/ExportButtons'
import type { PlanCuenta, Movimiento } from '@/types'

type MovimientoConCuenta = Movimiento & { plan_cuentas: { nombre: string; codigo: string } | null }

interface Props {
  empresaId: string
  periodoId: string
  cuentas: PlanCuenta[]
  movimientos: MovimientoConCuenta[]
  empresaNombre: string
  anio: number
}

export default function CajaAmericano({
  empresaId,
  periodoId,
  cuentas,
  movimientos,
  empresaNombre,
  anio,
}: Props) {
  const router = useRouter()
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const hoy = new Date().toISOString().slice(0, 10)
  const [form, setForm] = useState({
    fecha: hoy,
    n_comprobante: '',
    detalle: '',
    cuenta_debe_id: cuentas[0]?.id ?? '',
    cuenta_haber_id: cuentas[1]?.id ?? cuentas[0]?.id ?? '',
    monto: '',
  })

  // Orden cronológico ascendente (para el saldo acumulado). Las filas de un mismo asiento van juntas,
  // con el Debe primero y luego el Haber; los movimientos antiguos de una sola pata cuentan como un asiento propio.
  const grupos = useMemo(() => {
    const porAsiento = new Map<string, MovimientoConCuenta[]>()
    for (const m of movimientos) {
      const clave = m.asiento_id ?? m.id
      const lista = porAsiento.get(clave)
      if (lista) lista.push(m)
      else porAsiento.set(clave, [m])
    }
    const lista = [...porAsiento.entries()].map(([clave, filas]) => ({
      clave,
      fecha: filas[0].fecha,
      creado: filas.reduce((min, f) => (f.created_at < min ? f.created_at : min), filas[0].created_at),
      filas: [...filas].sort((x, y) => (y.debe || 0) - (x.debe || 0) || x.created_at.localeCompare(y.created_at)),
    }))
    lista.sort((x, y) => x.fecha.localeCompare(y.fecha) || x.creado.localeCompare(y.creado) || x.clave.localeCompare(y.clave))
    return lista
  }, [movimientos])

  const filas = useMemo(() => {
    let saldo = 0
    return grupos.flatMap((g) =>
      g.filas.map((m) => {
        saldo += (m.debe || 0) - (m.haber || 0)
        return { ...m, saldoAcumulado: saldo }
      })
    )
  }, [grupos])

  const totales = useMemo(() => {
    const ingresos = movimientos.reduce((acc, m) => acc + (m.debe || 0), 0)
    const egresos = movimientos.reduce((acc, m) => acc + (m.haber || 0), 0)
    return { ingresos, egresos, saldo: ingresos - egresos }
  }, [movimientos])

  // Mostrar más reciente primero en la tabla
  // (se invierte el orden de los asientos, no el de las filas dentro de cada asiento)
  const filasVisibles = useMemo(() => {
    const porClave = new Map(filas.map((f) => [f.id, f]))
    return [...grupos]
      .reverse()
      .flatMap((g) => g.filas.map((m, i) => ({ ...porClave.get(m.id)!, esPrimera: i === 0, esHaber: (m.haber || 0) > 0 && !(m.debe || 0) })))
  }, [grupos, filas])

  function resetForm() {
    setForm({
      fecha: hoy,
      n_comprobante: '',
      detalle: '',
      cuenta_debe_id: cuentas[0]?.id ?? '',
      cuenta_haber_id: cuentas[1]?.id ?? cuentas[0]?.id ?? '',
      monto: '',
    })
    setError(null)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    const montoNum = Number(form.monto.replace(/[^0-9]/g, ''))
    if (!montoNum || montoNum <= 0) {
      setError('Ingresa un monto válido')
      return
    }
    if (!form.cuenta_debe_id || !form.cuenta_haber_id) {
      setError('Selecciona ambas cuentas')
      return
    }
    if (form.cuenta_debe_id === form.cuenta_haber_id) {
      setError('La cuenta que aumenta (Debe) y la que disminuye (Haber) no pueden ser la misma')
      return
    }
    if (!form.detalle.trim()) {
      setError('Ingresa un detalle')
      return
    }

    setLoading(true)
    const supabase = createClient()
    const mes = new Date(form.fecha + 'T00:00:00').getMonth() + 1
    // Mismo asiento_id en ambas filas: vincula las dos patas de la transacción
    // y garantiza que el monto en Debe siempre calce con el monto en Haber.
    const asientoId = crypto.randomUUID()

    const base = {
      periodo_id: periodoId,
      empresa_id: empresaId,
      fecha: form.fecha,
      mes,
      n_comprobante: form.n_comprobante || null,
      detalle: form.detalle.trim(),
      asiento_id: asientoId,
    }

    const { error: insertError } = await supabase.from('movimientos').insert([
      { ...base, cuenta_id: form.cuenta_debe_id, debe: montoNum, haber: 0 },
      { ...base, cuenta_id: form.cuenta_haber_id, debe: 0, haber: montoNum },
    ])

    setLoading(false)

    if (insertError) {
      setError(mensajeErrorGuardado(insertError, 'Error al guardar el movimiento. Inténtalo de nuevo.'))
      return
    }

    resetForm()
    setShowForm(false)
    router.refresh()
  }

  async function handleDelete(m: MovimientoConCuenta) {
    const esAsiento = Boolean(m.asiento_id)
    const mensaje = esAsiento
      ? `¿Eliminar el asiento "${m.detalle}"?\n\nSe borran todas sus filas (gasto o ingreso, IVA y contrapartida). ` +
        (m.documento_cv_id
          ? 'El documento NO se borra del Libro de Compras y Ventas: quedará sin asiento y el IVA seguirá contando en el F29. Para volver a generarlo usa "Contabilizar documentos" en el Libro.\n\n'
          : '\n') +
        'Esta acción no se puede deshacer.'
      : '¿Eliminar este movimiento? Esta acción no se puede deshacer.'
    if (!confirm(mensaje)) return
    setDeletingId(m.id)
    const supabase = createClient()
    if (esAsiento) {
      await supabase.from('movimientos').delete().eq('asiento_id', m.asiento_id as string)
    } else {
      await supabase.from('movimientos').delete().eq('id', m.id)
    }
    setDeletingId(null)
    router.refresh()
  }

  return (
    <div>
      {filas.length > 0 && (
        <div className="flex justify-end mb-4">
          <ExportButtons
            filename={`caja-americano-${empresaNombre}-${anio}`}
            sheetName="Caja Americano"
            data={[
              ['Fecha', 'N° Comp.', 'Detalle', 'Cuenta', 'Debe', 'Haber'],
              ...filas.map((m) => [
                new Date(m.fecha + 'T00:00:00').toLocaleDateString('es-CL'),
                m.n_comprobante || '',
                m.detalle,
                m.plan_cuentas ? `${m.plan_cuentas.codigo} · ${m.plan_cuentas.nombre}` : '',
                m.debe || 0,
                m.haber || 0,
              ]),
            ]}
          />
        </div>
      )}
      {/* Resumen */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-surface border border-border rounded-card p-5">
          <div className="flex items-center gap-2 text-muted mb-1">
            <TrendingUp className="w-4 h-4" />
            <span className="text-xs font-medium">Total Debe</span>
          </div>
          <p className="text-xl font-semibold text-ink tabular-nums">{formatCLP(totales.ingresos)}</p>
        </div>
        <div className="bg-surface border border-border rounded-card p-5">
          <div className="flex items-center gap-2 text-muted mb-1">
            <TrendingDown className="w-4 h-4" />
            <span className="text-xs font-medium">Total Haber</span>
          </div>
          <p className="text-xl font-semibold text-ink tabular-nums">{formatCLP(totales.egresos)}</p>
        </div>
        <div className="bg-surface border border-border rounded-card p-5">
          <div className="flex items-center gap-2 text-muted mb-1">
            <Wallet className="w-4 h-4" />
            <span className="text-xs font-medium">Diferencia (Debe − Haber)</span>
          </div>
          <p className="text-xl font-semibold text-ink tabular-nums">{formatCLP(totales.saldo)}</p>
          <p className={`text-xs mt-1 ${totales.saldo === 0 ? 'text-success' : 'text-danger'}`}>
            {totales.saldo === 0 ? 'Cuadrado' : 'Descuadrado: revisa los asientos'}
          </p>
        </div>
      </div>

      {/* Header + botón agregar */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold text-ink">Movimientos</h2>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="flex items-center gap-2 bg-brand hover:bg-brand-hover active:bg-brand-hover
            text-white px-4 py-2 rounded-control text-sm font-medium transition-colors
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showForm ? 'Cancelar' : 'Nuevo movimiento'}
        </button>
      </div>

      {/* Formulario */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-surface border border-border rounded-card p-5 mb-6 space-y-4"
        >
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">Fecha</label>
              <input
                type="date"
                value={form.fecha}
                onChange={(e) => setForm((f) => ({ ...f, fecha: e.target.value }))}
                required
                className="w-full px-3 py-2 border border-border bg-surface text-ink rounded-control text-sm transition-colors
                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">N° Comprobante</label>
              <input
                type="text"
                value={form.n_comprobante}
                onChange={(e) => setForm((f) => ({ ...f, n_comprobante: e.target.value }))}
                placeholder="Opcional"
                className="w-full px-3 py-2 border border-border bg-surface text-ink rounded-control text-sm transition-colors
                  placeholder:text-muted
                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">Monto</label>
              <input
                type="text"
                inputMode="numeric"
                value={form.monto}
                onChange={(e) => setForm((f) => ({ ...f, monto: e.target.value }))}
                placeholder="0"
                required
                className="w-full px-3 py-2 border border-border bg-surface text-ink rounded-control text-sm tabular-nums transition-colors
                  placeholder:text-muted
                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">Cuenta que aumenta (Debe)</label>
              <select
                value={form.cuenta_debe_id}
                onChange={(e) => setForm((f) => ({ ...f, cuenta_debe_id: e.target.value }))}
                required
                className="w-full px-3 py-2 border border-border bg-surface text-ink rounded-control text-sm transition-colors
                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
              >
                {cuentas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.codigo} · {c.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">Cuenta que disminuye (Haber)</label>
              <select
                value={form.cuenta_haber_id}
                onChange={(e) => setForm((f) => ({ ...f, cuenta_haber_id: e.target.value }))}
                required
                className="w-full px-3 py-2 border border-border bg-surface text-ink rounded-control text-sm transition-colors
                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
              >
                {cuentas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.codigo} · {c.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">Detalle</label>
            <input
              type="text"
              value={form.detalle}
              onChange={(e) => setForm((f) => ({ ...f, detalle: e.target.value }))}
              placeholder="Descripción del movimiento"
              required
              className="w-full px-3 py-2 border border-border bg-surface text-ink rounded-control text-sm transition-colors
                placeholder:text-muted
                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
            />
          </div>

          {error && (
            <div className="bg-danger/[0.08] border border-danger/25 text-danger text-sm px-3.5 py-2.5 rounded-control">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex items-center justify-center gap-2 bg-brand hover:bg-brand-hover active:bg-brand-hover
              disabled:opacity-50 text-white px-4 py-2.5 rounded-control text-sm font-medium
              transition-colors w-full sm:w-auto
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />
                Guardando...
              </>
            ) : (
              'Guardar movimiento'
            )}
          </button>
        </form>
      )}

      {/* Tabla de movimientos */}
      <div className="bg-surface rounded-card border border-border overflow-hidden">
        {filasVisibles.length === 0 ? (
          <div className="text-center py-16">
            <Wallet className="w-10 h-10 text-muted mx-auto mb-3" />
            <p className="text-muted text-sm">Aún no hay movimientos en este período</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted">
                  <th className="px-4 py-3 font-medium">Fecha</th>
                  <th className="px-4 py-3 font-medium">N°</th>
                  <th className="px-4 py-3 font-medium">Detalle</th>
                  <th className="px-4 py-3 font-medium">Cuenta</th>
                  <th className="px-4 py-3 font-medium text-right">Debe</th>
                  <th className="px-4 py-3 font-medium text-right">Haber</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {filasVisibles.map((m) => (
                  <tr
                    key={m.id}
                    className={`hover:bg-background transition-colors ${
                      m.esPrimera ? 'border-t border-border first:border-t-0' : ''
                    }`}
                  >
                    <td className="px-4 py-2.5 text-muted whitespace-nowrap tabular-nums">
                      {m.esPrimera ? new Date(m.fecha + 'T00:00:00').toLocaleDateString('es-CL') : ''}
                    </td>
                    <td className="px-4 py-2.5 text-muted tabular-nums">{m.esPrimera ? m.n_comprobante || '—' : ''}</td>
                    <td className="px-4 py-2.5 text-ink font-medium">{m.esPrimera ? m.detalle : ''}</td>
                    <td className={`px-4 py-2.5 text-ink ${m.esHaber ? 'pl-9' : ''}`}>
                      {m.plan_cuentas?.nombre ?? '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right text-ink tabular-nums">
                      {m.debe > 0 ? formatCLP(m.debe) : ''}
                    </td>
                    <td className="px-4 py-2.5 text-right text-ink tabular-nums">
                      {m.haber > 0 ? formatCLP(m.haber) : ''}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {m.esPrimera && (
                        <button
                          onClick={() => handleDelete(m)}
                          disabled={deletingId === m.id}
                          className="text-muted hover:text-danger transition-colors
                            focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                          title={m.asiento_id ? 'Eliminar asiento completo' : 'Eliminar'}
                        >
                          {deletingId === m.id ? (
                            <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
