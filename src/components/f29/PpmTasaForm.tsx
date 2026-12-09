'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { mensajeErrorGuardado } from '@/lib/utils'

export default function PpmTasaForm({ empresaId, tasaInicial }: { empresaId: string; tasaInicial: number | null }) {
  const router = useRouter()
  const [valor, setValor] = useState(tasaInicial == null ? '' : String(tasaInicial).replace('.', ','))
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    const texto = valor.trim().replace(',', '.')
    const numero = texto === '' ? null : Number(texto)
    if (numero !== null && (Number.isNaN(numero) || numero < 0 || numero > 100)) {
      setError('Ingresa un porcentaje entre 0 y 100, por ejemplo 0,25.')
      return
    }
    setGuardando(true)
    const supabase = createClient()
    const { error: err } = await supabase.from('empresas').update({ ppm_tasa: numero }).eq('id', empresaId)
    setGuardando(false)
    if (err) {
      setError(mensajeErrorGuardado(err, 'No se pudo guardar la tasa de PPM. Inténtalo de nuevo.'))
      return
    }
    router.refresh()
  }

  return (
    <form onSubmit={guardar} className="flex flex-wrap items-end gap-3 print:hidden">
      <div>
        <label htmlFor="ppm-tasa" className="block text-xs font-medium text-muted mb-1">
          Tasa de PPM del cliente (%)
        </label>
        <input
          id="ppm-tasa"
          inputMode="decimal"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          placeholder="Ej: 0,25"
          className="w-32 px-3 py-2 border border-border bg-surface text-ink rounded-control text-sm transition-colors
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
        />
      </div>
      <button
        type="submit"
        disabled={guardando}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-control bg-brand text-white text-sm font-medium
          hover:bg-brand-hover transition-colors disabled:opacity-60
          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
      >
        {guardando && <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />}
        Guardar tasa
      </button>
      {error && <p className="text-sm text-danger w-full">{error}</p>}
    </form>
  )
}
