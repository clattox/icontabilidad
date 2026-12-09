'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { formatCLP, MESES, mensajeErrorGuardado } from '@/lib/utils'
import { Plus, Trash2, Loader2, TrendingUp, TrendingDown, Wallet, X } from 'lucide-react'
import SaldoInicial from '@/components/caja/SaldoInicial'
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
  mesesDeclarados?: number[]
}

export default function CajaAmericano({
  empresaId,
  periodoId,
  cuentas,
  movimientos,
  empresaNombre,
  anio,
  mesesDeclarados = [],
}: Props) {
  const router = useRouter()
  const [showForm, setShowForm] = useState(false)
  const [showSaldo, setShowSaldo] = useState(false)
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

  // La Caja Americano muestra solo el movimiento de plata: los asientos que tocan una cuenta de Caja o Banco.
  // Las compras y ventas a crédito (Proveedores / Clientes) no mueven plata y se ven en el Diario.
  // Los movimientos antiguos de una sola pata se muestran tal cual (Debe = ingreso, Haber = egreso).
  const idsDinero = useMemo(() => {
    const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
    return new Set(
      cuentas.filter((c) => c.tipo === 'activo' && /^(caja|banco)/.test(norm(c.nombre))).map((c) => c.id)
    )
  }, [cuentas])

  const saldoInicialActual = useMemo(() => {
    const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
    let caja = 0
    let banco = 0
    for (const m of movimientos) {
      if (m.detalle !== 'Saldo inicial' || !m.asiento_id || !(m.debe > 0)) continue
      const nombre = norm(m.plan_cuentas?.nombre ?? '')
      if (nombre.startsWith('caja')) caja += m.debe
      else if (nombre.startsWith('banco')) banco += m.debe
    }
    return { caja, banco }
  }, [movimientos])

  const { filas, sinCaja } = useMemo(() => {
    let saldo = 0
    let omitidos = 0
    const filas = grupos.flatMap((g) => {
      const base = g.filas[0]
      const esAntiguo = !base.asiento_id
      const patas = esAntiguo ? g.filas : g.filas.filter((m) => idsDinero.has(m.cuenta_id))
      if (patas.length === 0) {
        omitidos++
        return []
      }
      const ingreso = patas.reduce((acc, m) => acc + (m.debe || 0), 0)
      const egreso = patas.reduce((acc, m) => acc + (m.haber || 0), 0)
      saldo += ingreso - egreso
      const otras = esAntiguo ? [] : g.filas.filter((m) => !idsDinero.has(m.cuenta_id))
      const nombres = [...new Set(otras.map((m) => m.plan_cuentas?.nombre ?? ''))].filter(Boolean)
      const principales = nombres.filter((n) => !/^iva/i.test(n))
      const conIva = nombres.length > principales.length
      const cuenta = esAntiguo
        ? (base.plan_cuentas?.nombre ?? '—')
        : (principales.join(', ') || nombres.join(', ') || '—') + (conIva && principales.length ? ' + IVA' : '')
      const medio = esAntiguo
        ? ''
        : [...new Set(patas.map((m) => m.plan_cuentas?.nombre ?? ''))].filter(Boolean).join(', ')
      return [{ base, cuenta, medio, ingreso, egreso, saldoAcumulado: saldo }]
    })
    return { filas, sinCaja: omitidos }
  }, [grupos, idsDinero])

  const totales = useMemo(() => {
    const ingresos = filas.reduce((acc, f) => acc + f.ingreso, 0)
    const egresos = filas.reduce((acc, f) => acc + f.egreso, 0)
    return { ingresos, egresos, saldo: ingresos - egresos }
  }, [filas])

  // Mostrar más reciente primero en la tabla
  const filasVisibles = useMemo(() => [...filas].reverse(), [filas])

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

    if (form.fecha && mesesDeclarados.includes(Number(form.fecha.split('-')[1])) && !confirm('Este mes tiene el F29 declarado. Cambiar datos de este mes puede dejar el IVA distinto a lo que presentaste al SII.\n\n¿Quieres continuar de todas formas?')) return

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
    if (mesesDeclarados.includes(m.mes) && !confirm('Este mes tiene el F29 declarado. Cambiar datos de este mes puede dejar el IVA distinto a lo que presentaste al SII.\n\n¿Quieres continuar de todas formas?')) return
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
              ['Fecha', 'N° Comp.', 'Detalle', 'Cuenta', 'Medio', 'Ingreso', 'Egreso', 'Saldo'],
              ...filas.map((f) => [
                new Date(f.base.fecha + 'T00:00:00').toLocaleDateString('es-CL'),
                f.base.n_comprobante || '',
                f.base.detalle,
                f.cuenta,
                f.medio,
                f.ingreso,
                f.egreso,
                f.saldoAcumulado,
              ]),
            ]}
          />
        </div>
      )}
      {mesesDeclarados.length > 0 && (
        <p className="mb-4 text-xs text-muted">
          F29 declarado en: {[...mesesDeclarados].sort((a, b) => a - b).map((m) => MESES[m - 1]).join(', ')}. Cambiar movimientos de
          esos meses pedirá confirmación.
        </p>
      )}

      {/* Resumen */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-surface border border-border rounded-card p-5">
          <div className="flex items-center gap-2 text-muted mb-1">
            <TrendingUp className="w-4 h-4" />
            <span className="text-xs font-medium">Ingresos</span>
          </div>
          <p className="text-xl font-semibold text-ink tabular-nums">{formatCLP(totales.ingresos)}</p>
        </div>
        <div className="bg-surface border border-border rounded-card p-5">
          <div className="flex items-center gap-2 text-muted mb-1">
            <TrendingDown className="w-4 h-4" />
            <span className="text-xs font-medium">Egresos</span>
          </div>
          <p className="text-xl font-semibold text-ink tabular-nums">{formatCLP(totales.egresos)}</p>
        </div>
        <div className="bg-surface border border-border rounded-card p-5">
          <div className="flex items-center gap-2 text-muted mb-1">
            <Wallet className="w-4 h-4" />
            <span className="text-xs font-medium">Saldo en Caja y Banco</span>
          </div>
          <p className="text-xl font-semibold text-ink tabular-nums">{formatCLP(totales.saldo)}</p>
        </div>
      </div>

      {/* Header + botón agregar */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold text-ink">Movimientos</h2>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowSaldo((v) => !v)}
            className="rounded-control border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-background transition-colors
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          >
            {saldoInicialActual.caja + saldoInicialActual.banco > 0 ? 'Editar saldo inicial' : 'Saldo inicial'}
          </button>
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
      </div>

      {showSaldo && (
        <SaldoInicial
          empresaId={empresaId}
          periodoId={periodoId}
          anio={anio}
          cajaActual={saldoInicialActual.caja}
          bancoActual={saldoInicialActual.banco}
          onCerrar={() => setShowSaldo(false)}
        />
      )}

      {/* Formulario */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-surface border border-border rounded-card p-5 mb-6 space-y-4"
        >
          <p className="text-xs text-muted">
            Registra una transacción con dos cuentas: la que aumenta (Debe) y la que disminuye (Haber), por el mismo
            monto. Para que aparezca en esta Caja, una de las dos debe ser Caja o Banco; si no, la verás en el Diario.
          </p>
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
                  <th className="px-4 py-3 font-medium">Medio</th>
                  <th className="px-4 py-3 font-medium text-right">Ingreso</th>
                  <th className="px-4 py-3 font-medium text-right">Egreso</th>
                  <th className="px-4 py-3 font-medium text-right">Saldo</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {filasVisibles.map((f) => (
                  <tr key={f.base.id} className="border-b border-border last:border-0 hover:bg-background transition-colors">
                    <td className="px-4 py-3 text-muted whitespace-nowrap tabular-nums">
                      {new Date(f.base.fecha + 'T00:00:00').toLocaleDateString('es-CL')}
                    </td>
                    <td className="px-4 py-3 text-muted tabular-nums">{f.base.n_comprobante || '—'}</td>
                    <td className="px-4 py-3 text-ink">{f.base.detalle}</td>
                    <td className="px-4 py-3 text-muted">{f.cuenta}</td>
                    <td className="px-4 py-3 text-muted">{f.medio || '—'}</td>
                    <td className="px-4 py-3 text-right text-success font-medium tabular-nums">
                      {f.ingreso > 0 ? formatCLP(f.ingreso) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right text-danger font-medium tabular-nums">
                      {f.egreso > 0 ? formatCLP(f.egreso) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right text-ink font-medium whitespace-nowrap tabular-nums">
                      {formatCLP(f.saldoAcumulado)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => handleDelete(f.base)}
                        disabled={deletingId === f.base.id}
                        className="text-muted hover:text-danger transition-colors
                          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                        title={f.base.asiento_id ? 'Eliminar asiento completo' : 'Eliminar'}
                      >
                        {deletingId === f.base.id ? (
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
      <p className="mt-3 text-xs text-muted">
        Aquí ves solo el movimiento de plata (Caja y Banco).
        {sinCaja > 0 &&
          ` Hay ${sinCaja} asiento${sinCaja === 1 ? '' : 's'} sin movimiento de plata (por ejemplo compras o ventas a crédito): los ves completos en el Diario.`}
      </p>
    </div>
  )
}
