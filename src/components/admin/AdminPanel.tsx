'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Power, Pencil, KeyRound, Trash2, Loader2, X, AlertTriangle } from 'lucide-react'
import { perfilBloqueado, diasDesde } from '@/lib/utils'
import type { Perfil, Plan } from '@/types'
import { EMPRESAS_POR_PLAN } from '@/lib/planes'

const PLAN_LABEL: Record<string, string> = {
  trial: 'Prueba',
  free: 'Gratuito',
  basico: 'Básico',
  pro: 'Pro',
}
const PLANES: Plan[] = ['trial', 'free', 'basico', 'pro']

interface FormEdicion {
  plan: Plan
  trial_vence_el: string
  max_empresas: number
}

export default function AdminPanel({
  perfiles,
  empresasPorContador,
}: {
  perfiles: Perfil[]
  empresasPorContador: Record<string, number>
}) {
  const router = useRouter()
  const [cargando, setCargando] = useState<string | null>(null)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [form, setForm] = useState<FormEdicion>({ plan: 'trial', trial_vence_el: '', max_empresas: 3 })
  const [eliminando, setEliminando] = useState<Perfil | null>(null)
  const [confirmarEmail, setConfirmarEmail] = useState('')
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)

  function abrirEdicion(p: Perfil) {
    setAviso(null)
    setEditandoId(p.id)
    setForm({ plan: p.plan, trial_vence_el: p.trial_vence_el ?? '', max_empresas: p.max_empresas })
  }

  async function llamar(ruta: string, body: Record<string, unknown>) {
    const res = await fetch(ruta, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      if (data?.requiere2fa) {
        router.push(`/dashboard/perfil/verificar-2fa?next=/dashboard/admin`)
        throw new Error('Verificación en dos pasos requerida')
      }
      throw new Error(data?.error || 'Ocurrió un error')
    }
    return data
  }

  async function toggleActivo(p: Perfil) {
    setCargando(`${p.id}:activo`)
    setAviso(null)
    try {
      await llamar('/api/admin/toggle-activo', { perfilId: p.id, activo: !p.activo })
      router.refresh()
    } catch (e) {
      setAviso({ tipo: 'error', texto: e instanceof Error ? e.message : 'No se pudo actualizar' })
    } finally {
      setCargando(null)
    }
  }

  async function guardarEdicion(p: Perfil) {
    setCargando(`${p.id}:editar`)
    setAviso(null)
    try {
      await llamar('/api/admin/actualizar-plan', {
        perfilId: p.id,
        plan: form.plan,
        trial_vence_el: form.trial_vence_el || null,
        max_empresas: form.max_empresas,
      })
      setEditandoId(null)
      router.refresh()
    } catch (e) {
      setAviso({ tipo: 'error', texto: e instanceof Error ? e.message : 'No se pudo guardar' })
    } finally {
      setCargando(null)
    }
  }

  async function resetPassword(p: Perfil) {
    setCargando(`${p.id}:reset`)
    setAviso(null)
    try {
      await llamar('/api/admin/reset-password', { email: p.email })
      setAviso({ tipo: 'ok', texto: `Se envió un correo de recuperación a ${p.email}` })
    } catch (e) {
      setAviso({ tipo: 'error', texto: e instanceof Error ? e.message : 'No se pudo enviar el correo' })
    } finally {
      setCargando(null)
    }
  }

  async function confirmarEliminacion() {
    if (!eliminando) return
    setCargando(`${eliminando.id}:eliminar`)
    setAviso(null)
    try {
      await llamar('/api/admin/eliminar-cuenta', { perfilId: eliminando.id, confirmarEmail })
      setEliminando(null)
      setConfirmarEmail('')
      router.refresh()
    } catch (e) {
      setAviso({ tipo: 'error', texto: e instanceof Error ? e.message : 'No se pudo eliminar la cuenta' })
    } finally {
      setCargando(null)
    }
  }

  return (
    <div>
      {aviso && (
        <div
          className={`mb-4 rounded-card border p-3 text-sm ${
            aviso.tipo === 'ok'
              ? 'bg-brand/[0.06] border-brand/25 text-brand'
              : 'bg-danger/[0.06] border-danger/25 text-danger'
          }`}
        >
          {aviso.texto}
        </div>
      )}

      <div className="bg-surface rounded-card border border-border divide-y divide-border">
        {perfiles.length === 0 && <p className="p-6 text-sm text-muted">No hay cuentas registradas.</p>}
        {perfiles.map((p) => {
          const bloqueado = perfilBloqueado(p)
          const diasParaEliminacion = p.trial_vence_el ? Math.max(0, 90 - diasDesde(p.trial_vence_el)) : null
          const editando = editandoId === p.id
          return (
            <div key={p.id} className="p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-ink">{p.nombre}</p>
                    <span className="text-xs font-medium px-2 py-0.5 rounded-pill bg-background text-muted border border-border">
                      {PLAN_LABEL[p.plan] ?? p.plan}
                    </span>
                    {!p.activo && (
                      <span className="text-xs font-medium px-2 py-0.5 rounded-pill bg-danger/[0.1] text-danger">
                        Desactivada
                      </span>
                    )}
                    {bloqueado && p.activo && (
                      <span className="text-xs font-medium px-2 py-0.5 rounded-pill bg-warning/[0.1] text-warning">
                        Trial vencido
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted mt-0.5">{p.email}</p>
                  <p className="text-xs text-muted mt-1">
                    {empresasPorContador[p.id] ?? 0} empresa(s)
                    {p.trial_vence_el &&
                      ` · vence ${new Date(p.trial_vence_el + 'T00:00:00').toLocaleDateString('es-CL')}`}
                    {bloqueado &&
                      diasParaEliminacion !== null &&
                      ` · eliminación elegible en ${diasParaEliminacion} días`}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => toggleActivo(p)}
                    disabled={cargando === `${p.id}:activo`}
                    className="p-2 rounded-control text-muted hover:text-ink hover:bg-background transition-colors
                      disabled:opacity-50 disabled:cursor-not-allowed
                      focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                    title={p.activo ? 'Desactivar cuenta' : 'Activar cuenta'}
                  >
                    {cargando === `${p.id}:activo` ? (
                      <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />
                    ) : (
                      <Power className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    onClick={() => (editando ? setEditandoId(null) : abrirEdicion(p))}
                    className="p-2 rounded-control text-muted hover:text-ink hover:bg-background transition-colors
                      focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                    title="Editar plan y vencimiento"
                  >
                    {editando ? <X className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={() => resetPassword(p)}
                    disabled={cargando === `${p.id}:reset`}
                    className="p-2 rounded-control text-muted hover:text-ink hover:bg-background transition-colors
                      disabled:opacity-50 disabled:cursor-not-allowed
                      focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                    title="Enviar correo de recuperación de contraseña"
                  >
                    {cargando === `${p.id}:reset` ? (
                      <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />
                    ) : (
                      <KeyRound className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    onClick={() => setEliminando(p)}
                    className="p-2 rounded-control text-muted hover:text-danger hover:bg-danger/[0.06] transition-colors
                      focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                    title="Eliminar cuenta definitivamente"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {editando && (
                <div className="mt-4 pt-4 border-t border-border grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="text-sm">
                    <span className="block text-muted mb-1">Plan</span>
                    <select
                      value={form.plan}
                      onChange={(e) => {
                        const plan = e.target.value as Plan
                        // Al cambiar de plan se sugiere el límite de empresas de ese plan (editable abajo)
                        setForm((f) => ({ ...f, plan, max_empresas: EMPRESAS_POR_PLAN[plan] }))
                      }}
                      className="w-full border border-border rounded-control px-3 py-2 bg-surface text-ink text-sm
                        focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                    >
                      {PLANES.map((pl) => (
                        <option key={pl} value={pl}>
                          {PLAN_LABEL[pl]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm">
                    <span className="block text-muted mb-1">Vence el (solo trial)</span>
                    <input
                      type="date"
                      value={form.trial_vence_el}
                      onChange={(e) => setForm((f) => ({ ...f, trial_vence_el: e.target.value }))}
                      className="w-full border border-border rounded-control px-3 py-2 bg-surface text-ink text-sm
                        focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                    />
                  </label>
                  <label className="text-sm">
                    <span className="block text-muted mb-1">Máx. empresas</span>
                    <input
                      type="number"
                      min={1}
                      value={form.max_empresas}
                      onChange={(e) => setForm((f) => ({ ...f, max_empresas: Number(e.target.value) }))}
                      className="w-full border border-border rounded-control px-3 py-2 bg-surface text-ink text-sm
                        focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                    />
                    <span className="block text-xs text-muted mt-1">
                      Sugerido para {PLAN_LABEL[form.plan]}: {EMPRESAS_POR_PLAN[form.plan]}
                    </span>
                  </label>
                  <div className="sm:col-span-3 flex justify-end">
                    <button
                      onClick={() => guardarEdicion(p)}
                      disabled={cargando === `${p.id}:editar`}
                      className="flex items-center gap-2 bg-brand hover:bg-brand-hover text-white px-4 py-2 rounded-control text-sm font-medium transition-colors
                        disabled:opacity-60 disabled:cursor-not-allowed
                        focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                    >
                      {cargando === `${p.id}:editar` && <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />}
                      Guardar
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {eliminando && (
        <div className="fixed inset-0 bg-ink/40 flex items-center justify-center p-4 z-50">
          <div className="bg-surface rounded-card border border-border p-6 max-w-sm w-full">
            <div className="flex items-start gap-3 mb-4">
              <AlertTriangle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold text-ink">Eliminar cuenta definitivamente</h3>
                <p className="text-sm text-muted mt-1">
                  Se borrarán {eliminando.nombre} ({eliminando.email}) y todas sus empresas y datos. Esta
                  acción no se puede deshacer.
                </p>
              </div>
            </div>
            <label className="text-sm block mb-4">
              <span className="block text-muted mb-1">Escribe el correo de la cuenta para confirmar</span>
              <input
                type="text"
                value={confirmarEmail}
                onChange={(e) => setConfirmarEmail(e.target.value)}
                placeholder={eliminando.email}
                className="w-full border border-border rounded-control px-3 py-2 bg-background text-ink text-sm
                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setEliminando(null)
                  setConfirmarEmail('')
                }}
                className="px-4 py-2 rounded-control text-sm text-muted hover:text-ink hover:bg-background transition-colors
                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
              >
                Cancelar
              </button>
              <button
                onClick={confirmarEliminacion}
                disabled={
                  confirmarEmail.trim().toLowerCase() !== eliminando.email.toLowerCase() ||
                  cargando === `${eliminando.id}:eliminar`
                }
                className="flex items-center gap-2 bg-danger hover:opacity-90 text-white px-4 py-2 rounded-control text-sm font-medium transition-colors
                  disabled:opacity-50 disabled:cursor-not-allowed
                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
              >
                {cargando === `${eliminando.id}:eliminar` && <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />}
                Eliminar definitivamente
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
