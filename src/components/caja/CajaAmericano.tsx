'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { formatCLP } from '@/lib/utils'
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

type Tipo = 'ingreso' | 'egreso'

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
    cuenta_id: cuentas[0]?.id ?? '',
    tipo: 'ingreso' as Tipo,
    monto: '',
  })

  // Orden cronológico ascendente para calcular saldo acumulado correctamente
  const filas = useMemo(() => {
    const ordenados = [...movimientos].sort((a, b) => {
      if (a.fecha !== b.fecha) return a.fecha.localeCompare(b.fecha)
      return a.created_at.localeCompare(b.created_at)
    })
    let saldo = 0
    return ordenados.map((m) => {
      saldo += (m.debe || 0) - (m.haber || 0)
      return { ...m, saldoAcumulado: saldo }
    })
  }, [movimientos])

  const totales = useMemo(() => {
    const ingresos = movimientos.reduce((acc, m) => acc + (m.debe || 0), 0)
    const egresos = movimientos.reduce((acc, m) => acc + (m.haber || 0), 0)
    return { ingresos, egresos, saldo: ingresos - egresos }
  }, [movimientos])

  // Mostrar más reciente primero en la tabla
  const filasVisibles = [...filas].reverse()

  function resetForm() {
    setForm({
      fecha: hoy,
      n_comprobante: '',
      detalle: '',
      cuenta_id: cuentas[0]?.id ?? '',
      tipo: 'ingreso',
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
    if (!form.cuenta_id) {
      setError('Selecciona una cuenta')
      return
    }
    if (!form.detalle.trim()) {
      setError('Ingresa un detalle')
      return
    }

    setLoading(true)
    const supabase = createClient()
    const mes = new Date(form.fecha + 'T00:00:00').getMonth() + 1

    const { error: insertError } = await supabase.from('movimientos').insert({
      periodo_id: periodoId,
      empresa_id: empresaId,
      fecha: form.fecha,
      mes,
      n_comprobante: form.n_comprobante || null,
      detalle: form.detalle.trim(),
      cuenta_id: form.cuenta_id,
      debe: form.tipo === 'ingreso' ? montoNum : 0,
      haber: form.tipo === 'egreso' ? montoNum : 0,
    })

    setLoading(false)

    if (insertError) {
      setError('Error al guardar el movimiento. Inténtalo de nuevo.')
      return
    }

    resetForm()
    setShowForm(false)
    router.refresh()
  }

  async function handleDelete(id: string) {
    if (!confirm('¿Eliminar este movimiento? Esta acción no se puede deshacer.')) return
    setDeletingId(id)
    const supabase = createClient()
    await supabase.from('movimientos').delete().eq('id', id)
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
              ['Fecha', 'N° Comp.', 'Detalle', 'Cuenta', 'Debe', 'Haber', 'Saldo'],
              ...filas.map((m) => [
                new Date(m.fecha + 'T00:00:00').toLocaleDateString('es-CL'),
                m.n_comprobante || '',
                m.detalle,
                m.plan_cuentas ? `${m.plan_cuentas.codigo} · ${m.plan_cuentas.nombre}` : '',
                m.debe || 0,
                m.haber || 0,
                m.saldoAcumulado,
              ]),
            ]}
          />
        </div>
      )}
      {/* Resumen */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-surface border border-border rounded-card p-5">
          <div className="flex items-center gap-2 text-success mb-1">
            <TrendingUp className="w-4 h-4" />
            <span className="text-xs font-medium">Ingresos</span>
          </div>
          <p className="text-xl font-semibold text-ink tabular-nums">{formatCLP(totales.ingresos)}</p>
        </div>
        <div className="bg-surface border border-border rounded-card p-5">
          <div className="flex items-center gap-2 text-danger mb-1">
            <TrendingDown className="w-4 h-4" />
            <span className="text-xs font-medium">Egresos</span>
          </div>
          <p className="text-xl font-semibold text-ink tabular-nums">{formatCLP(totales.egresos)}</p>
        </div>
        <div className="bg-surface border border-border rounded-card p-5">
          <div className="flex items-center gap-2 text-muted mb-1">
            <Wallet className="w-4 h-4" />
            <span className="text-xs font-medium">Saldo</span>
          </div>
          <p className="text-xl font-semibold text-ink tabular-nums">{formatCLP(totales.saldo)}</p>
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
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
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
              <label className="block text-xs font-medium text-muted mb-1.5">Tipo</label>
              <select
                value={form.tipo}
                onChange={(e) => setForm((f) => ({ ...f, tipo: e.target.value as Tipo }))}
                className="w-full px-3 py-2 border border-border bg-surface text-ink rounded-control text-sm transition-colors
                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
              >
                <option value="ingreso">Ingreso</option>
                <option value="egreso">Egreso</option>
              </select>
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
              <label className="block text-xs font-medium text-muted mb-1.5">Cuenta</label>
              <select
                value={form.cuenta_id}
                onChange={(e) => setForm((f) => ({ ...f, cuenta_id: e.target.value }))}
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
                  <th className="px-4 py-3 font-medium text-right">Ingreso</th>
                  <th className="px-4 py-3 font-medium text-right">Egreso</th>
                  <th className="px-4 py-3 font-medium text-right">Saldo</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {filasVisibles.map((m) => (
                  <tr key={m.id} className="border-b border-border last:border-0 hover:bg-background transition-colors">
                    <td className="px-4 py-3 text-muted whitespace-nowrap tabular-nums">
                      {new Date(m.fecha + 'T00:00:00').toLocaleDateString('es-CL')}
                    </td>
                    <td className="px-4 py-3 text-muted tabular-nums">{m.n_comprobante || '—'}</td>
                    <td className="px-4 py-3 text-ink">{m.detalle}</td>
                    <td className="px-4 py-3 text-muted">{m.plan_cuentas?.nombre ?? '—'}</td>
                    <td className="px-4 py-3 text-right text-success font-medium tabular-nums">
                      {m.debe > 0 ? formatCLP(m.debe) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right text-danger font-medium tabular-nums">
                      {m.haber > 0 ? formatCLP(m.haber) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right text-ink font-medium whitespace-nowrap tabular-nums">
                      {formatCLP(m.saldoAcumulado)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => handleDelete(m.id)}
                        disabled={deletingId === m.id}
                        className="text-muted hover:text-danger transition-colors
                          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                        title="Eliminar"
                      >
                        {deletingId === m.id ? (
                          <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </button>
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
