'use client'

import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { ShieldCheck, Loader2 } from 'lucide-react'

function VerificarDosPasosForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const next = searchParams.get('next') ?? '/dashboard'
  const supabase = createClient()

  const [cargando, setCargando] = useState(true)
  const [factorId, setFactorId] = useState<string | null>(null)
  const [codigo, setCodigo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [verificando, setVerificando] = useState(false)

  useEffect(() => {
    async function preparar() {
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      if (aal?.currentLevel === 'aal2') {
        router.replace(next)
        return
      }
      const { data } = await supabase.auth.mfa.listFactors()
      const factor = data?.totp.find((f) => f.status === 'verified')
      setFactorId(factor?.id ?? null)
      setCargando(false)
    }
    preparar()
  }, [supabase, router, next])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!factorId) return
    setError(null)
    setVerificando(true)
    const { error: err } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: codigo })
    setVerificando(false)
    if (err) {
      setError(err.message)
      return
    }
    router.replace(next)
  }

  if (cargando) {
    return <Loader2 className="w-5 h-5 animate-spin motion-reduce:animate-none text-muted" />
  }

  if (!factorId) {
    return (
      <p className="text-sm text-muted">
        No se encontró una verificación en dos pasos activa para tu cuenta.
      </p>
    )
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="flex items-center gap-2 text-ink mb-4">
        <ShieldCheck className="w-5 h-5" />
        <p className="font-medium">Verificación en dos pasos</p>
      </div>
      <p className="text-sm text-muted mb-4">Ingresa el código de tu app autenticadora para continuar.</p>

      {error && (
        <div className="mb-4 bg-danger/[0.08] border border-danger/25 text-danger text-sm rounded-control p-3">
          {error}
        </div>
      )}

      <label className="text-sm block mb-4">
        <span className="block text-muted mb-1">Código de 6 dígitos</span>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          placeholder="000000"
          className="w-full border border-border rounded-control px-3 py-2 bg-background text-ink text-sm
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
        />
      </label>
      <button
        type="submit"
        disabled={verificando || codigo.length < 6}
        className="flex items-center gap-2 bg-brand hover:bg-brand-hover text-white px-4 py-2 rounded-control text-sm font-medium transition-colors
          disabled:opacity-60 disabled:cursor-not-allowed
          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
      >
        {verificando && <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />}
        Verificar
      </button>
    </form>
  )
}

export default function VerificarDosPasosPage() {
  return (
    <div className="max-w-sm mx-auto mt-16">
      <div className="bg-surface rounded-card border border-border p-6">
        <Suspense fallback={<Loader2 className="w-5 h-5 animate-spin motion-reduce:animate-none text-muted" />}>
          <VerificarDosPasosForm />
        </Suspense>
      </div>
    </div>
  )
}
