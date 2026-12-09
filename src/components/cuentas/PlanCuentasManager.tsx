'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Plus, Loader2, Power } from 'lucide-react'
import { mensajeErrorGuardado } from '@/lib/utils'
import type { PlanCuenta } from '@/types'

const TIPOS: { value: PlanCuenta['tipo']; label: string }[] = [
  { value: 'activo', label: 'Activo' },
  { value: 'pasivo', label: 'Pasivo' },
  { value: 'resultado', label: 'Resultado (ingreso/gasto)' },
  { value: 'orden', label: 'Orden' },
]

const NATURALEZAS: { value: 'ingreso' | 'gasto'; label: string }[] = [
  { value: 'ingreso', label: 'Ingreso' },
  { value: 'gasto', label: 'Gasto' },
]

export default function PlanCuentasManager({
  empresaId,
  cuentas,
}: {
  empresaId: string
  cuentas: PlanCuenta[]
}) {
  const router = useRouter()
  const supabase = createClient()
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [cambiandoTipoId, setCambiandoTipoId] = useState<string | null>(null)
  const [cambiandoNaturalezaId, setCambiandoNaturalezaId] = useState<string | null>(null)
  const [form, setForm] = useState({
    codigo: '',
    nombre: '',
    tipo: 'activo' as PlanCuenta['tipo'],
    naturaleza: 'ingreso' as 'ingreso' | 'gasto',
  })

  async function crear(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!form.codigo.trim() || !form.nombre.trim()) {
      setError('Completa código y nombre')
      return
    }
    setLoading(true)
    const { error: err } = await supabase.from('plan_cuentas').insert({
      empresa_id: empresaId,
      codigo: form.codigo.trim(),
      nombre: form.nombre.trim(),
      tipo: form.tipo,
      naturaleza: form.tipo === 'resultado' ? form.naturaleza : null,
      activa: true,
    })
    setLoading(false)
    if (err) {
      setError(
        err.message.includes('duplicate')
          ? 'Ya existe una cuenta con ese código'
          : mensajeErrorGuardado(err, err.message)
      )
      return
    }
    setForm({ codigo: '', nombre: '', tipo: 'activo', naturaleza: 'ingreso' })
    setShowForm(false)
    router.refresh()
  }

  async function toggleActiva(c: PlanCuenta) {
    setTogglingId(c.id)
    await supabase.from('plan_cuentas').update({ activa: !c.activa }).eq('id', c.id)
    setTogglingId(null)
    router.refresh()
  }

  async function cambiarTipo(c: PlanCuenta, nuevoTipo: PlanCuenta['tipo']) {
    if (nuevoTipo === c.tipo) return
    setCambiandoTipoId(c.id)
    await supabase
      .from('plan_cuentas')
      .update({
        tipo: nuevoTipo,
        // Si deja de ser 'resultado' la naturaleza no aplica; si pasa a serlo, parte en 'ingreso'
        naturaleza: nuevoTipo === 'resultado' ? (c.naturaleza ?? 'ingreso') : null,
      })
      .eq('id', c.id)
    setCambiandoTipoId(null)
    router.refresh()
  }

  async function cambiarNaturaleza(c: PlanCuenta, nuevaNaturaleza: 'ingreso' | 'gasto') {
    if (nuevaNaturaleza === c.naturaleza) return
    setCambiandoNaturalezaId(c.id)
    await supabase.from('plan_cuentas').update({ naturaleza: nuevaNaturaleza }).eq('id', c.id)
    setCambiandoNaturalezaId(null)
    router.refresh()
  }

  const grupos = TIPOS.map((t) => ({
    ...t,
    cuentas: cuentas.filter((c) => c.tipo === t.value).sort((a, b) => a.codigo.localeCompare(b.codigo)),
  }))

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <button
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Nueva cuenta
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={crear}
          className="rounded-xl border border-gray-200 bg-white p-4 flex flex-wrap items-end gap-3"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500">Código</label>
            <input
              value={form.codigo}
              onChange={(e) => setForm((f) => ({ ...f, codigo: e.target.value }))}
              className="w-28 rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
              placeholder="110"
            />
          </div>
          <div className="flex-1 min-w-[180px]">
            <label className="mb-1 block text-xs font-medium text-gray-500">Nombre</label>
            <input
              value={form.nombre}
              onChange={(e) => setForm((f) => ({ ...f, nombre: e.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
              placeholder="Caja"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500">Tipo</label>
            <select
              value={form.tipo}
              onChange={(e) => setForm((f) => ({ ...f, tipo: e.target.value as PlanCuenta['tipo'] }))}
              className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
            >
              {TIPOS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          {form.tipo === 'resultado' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-500">Naturaleza</label>
              <select
                value={form.naturaleza}
                onChange={(e) => setForm((f) => ({ ...f, naturaleza: e.target.value as 'ingreso' | 'gasto' }))}
                className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
              >
                {NATURALEZAS.map((n) => (
                  <option key={n.value} value={n.value}>
                    {n.label}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Crear'}
          </button>
          {error && <p className="text-xs text-red-600 w-full">{error}</p>}
        </form>
      )}

      {grupos.map((g) => (
        <div key={g.value} className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-100 bg-gray-50/50">
            <h2 className="font-semibold text-gray-900 text-sm">{g.label}</h2>
          </div>
          {g.cuentas.length === 0 ? (
            <p className="text-gray-400 text-sm px-5 py-4">Sin cuentas de este tipo</p>
          ) : (
            <table className="w-full text-sm">
              <tbody>
                {g.cuentas.map((c) => (
                  <tr key={c.id} className="border-b border-gray-100 last:border-0">
                    <td className="px-5 py-2.5 text-gray-500 w-20">{c.codigo}</td>
                    <td className={`px-5 py-2.5 ${c.activa ? 'text-gray-900' : 'text-gray-400 line-through'}`}>
                      {c.nombre}
                    </td>
                    <td className="px-5 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-3">
                        {c.tipo === 'resultado' && (
                          <select
                            value={c.naturaleza ?? 'ingreso'}
                            disabled={cambiandoNaturalezaId === c.id}
                            onChange={(e) => cambiarNaturaleza(c, e.target.value as 'ingreso' | 'gasto')}
                            className="rounded-lg border border-gray-200 px-2 py-1 text-xs text-gray-600"
                            title="Ingreso o Gasto (determina si aparece en el Balance como Ingreso o Egreso)"
                          >
                            {NATURALEZAS.map((n) => (
                              <option key={n.value} value={n.value}>
                                {n.label}
                              </option>
                            ))}
                          </select>
                        )}
                        <select
                          value={c.tipo}
                          disabled={cambiandoTipoId === c.id}
                          onChange={(e) => cambiarTipo(c, e.target.value as PlanCuenta['tipo'])}
                          className="rounded-lg border border-gray-200 px-2 py-1 text-xs text-gray-600"
                          title="Cambiar tipo de cuenta"
                        >
                          {TIPOS.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={() => toggleActiva(c)}
                          disabled={togglingId === c.id}
                          className={`inline-flex items-center gap-1 text-xs font-medium ${
                            c.activa ? 'text-gray-400 hover:text-red-600' : 'text-gray-400 hover:text-green-600'
                          }`}
                          title={c.activa ? 'Desactivar' : 'Activar'}
                        >
                          <Power className="h-3.5 w-3.5" />
                          {c.activa ? 'Desactivar' : 'Activar'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ))}
    </div>
  )
}
