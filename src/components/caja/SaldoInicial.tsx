'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Info, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { guardarSaldoInicial } from '@/lib/contabilizar'
import { mensajeErrorGuardado } from '@/lib/utils'

const INPUT =
  'w-full rounded-control border border-border bg-surface text-ink px-3 py-2 text-sm tabular-nums ' +
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]'

export default function SaldoInicial({
  empresaId,
  periodoId,
  anio,
  cajaActual,
  bancoActual,
  onCerrar,
}: {
  empresaId: string
  periodoId: string
  anio: number
  cajaActual: number
  bancoActual: number
  onCerrar: () => void
}) {
  const router = useRouter()
  const [caja, setCaja] = useState(cajaActual ? String(cajaActual) : '')
  const [banco, setBanco] = useState(bancoActual ? String(bancoActual) : '')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const c = Math.round(Number(caja) || 0)
    const b = Math.round(Number(banco) || 0)
    if (c < 0 || b < 0) {
      setError('Los saldos no pueden ser negativos.')
      return
    }
    setGuardando(true)
    try {
      await guardarSaldoInicial(createClient(), { empresaId, periodoId, anio, caja: c, banco: b })
      router.refresh()
      onCerrar()
    } catch (err) {
      setError(mensajeErrorGuardado(err as { code?: string }, 'No se pudo guardar el saldo inicial. Inténtalo de nuevo.'))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={guardar} className="bg-surface border border-border rounded-card p-5 mb-6 space-y-4">
      <div className="flex items-start gap-2 text-sm text-muted">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Es la plata que había en Caja y en el Banco al comenzar el año {anio}. Se registra el 1 de enero como un
          asiento de apertura (Debe Caja y Banco, Haber &quot;Capital y Saldo Inicial&quot;), y desde ahí parte el saldo.
          Si ya habías cargado uno, este lo reemplaza. Déjalo en 0 si la empresa partió sin plata.
        </span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="saldo-caja" className="mb-1 block text-xs font-medium text-muted">
            Saldo inicial en Caja (efectivo)
          </label>
          <input id="saldo-caja" inputMode="numeric" value={caja} onChange={(e) => setCaja(e.target.value)} placeholder="0" className={INPUT} />
        </div>
        <div>
          <label htmlFor="saldo-banco" className="mb-1 block text-xs font-medium text-muted">
            Saldo inicial en Banco
          </label>
          <input id="saldo-banco" inputMode="numeric" value={banco} onChange={(e) => setBanco(e.target.value)} placeholder="0" className={INPUT} />
        </div>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={guardando}
          className="inline-flex items-center gap-2 rounded-control bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60 transition-colors
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
        >
          {guardando && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
          Guardar saldo inicial
        </button>
        <button
          type="button"
          onClick={onCerrar}
          className="rounded-control border border-border px-4 py-2 text-sm font-medium text-ink hover:bg-background transition-colors
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
        >
          Cancelar
        </button>
      </div>
    </form>
  )
}
