'use client'

import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { ShieldCheck, Loader2, Smartphone } from 'lucide-react'

export default function SeguridadPage() {
  const supabase = createClient()
  const [cargando, setCargando] = useState(true)
  const [factorVerificado, setFactorVerificado] = useState<{ id: string } | null>(null)
  const [enrolando, setEnrolando] = useState(false)
  const [qr, setQr] = useState<string | null>(null)
  const [secreto, setSecreto] = useState<string | null>(null)
  const [factorIdPendiente, setFactorIdPendiente] = useState<string | null>(null)
  const [codigo, setCodigo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [verificando, setVerificando] = useState(false)
  const [desactivando, setDesactivando] = useState(false)

  const cargarFactores = useCallback(async () => {
    setCargando(true)
    const { data, error: err } = await supabase.auth.mfa.listFactors()
    if (!err) {
      const verificado = data.totp.find((f) => f.status === 'verified')
      setFactorVerificado(verificado ? { id: verificado.id } : null)
    }
    setCargando(false)
  }, [supabase])

  useEffect(() => {
    cargarFactores()
  }, [cargarFactores])

  async function iniciarEnrolamiento() {
    setError(null)
    setEnrolando(true)
    const { data, error: err } = await supabase.auth.mfa.enroll({ factorType: 'totp' })
    setEnrolando(false)
    if (err) {
      setError(err.message)
      return
    }
    setFactorIdPendiente(data.id)
    setQr(data.totp.qr_code)
    setSecreto(data.totp.secret)
  }

  async function verificarCodigo(e: React.FormEvent) {
    e.preventDefault()
    if (!factorIdPendiente) return
    setError(null)
    setVerificando(true)
    const { error: err } = await supabase.auth.mfa.challengeAndVerify({
      factorId: factorIdPendiente,
      code: codigo,
    })
    setVerificando(false)
    if (err) {
      setError(err.message)
      return
    }
    setQr(null)
    setSecreto(null)
    setFactorIdPendiente(null)
    setCodigo('')
    await cargarFactores()
  }

  async function desactivar() {
    if (!factorVerificado) return
    setError(null)
    setDesactivando(true)
    const { error: err } = await supabase.auth.mfa.unenroll({ factorId: factorVerificado.id })
    setDesactivando(false)
    if (err) {
      setError(err.message)
      return
    }
    await cargarFactores()
  }

  return (
    <div className="max-w-lg">
      <h1 className="text-display font-semibold text-ink mb-1">Seguridad</h1>
      <p className="text-muted text-sm mb-8">Verificación en dos pasos para tu cuenta</p>

      {cargando ? (
        <Loader2 className="w-5 h-5 animate-spin motion-reduce:animate-none text-muted" />
      ) : (
        <div className="bg-surface rounded-card border border-border p-6">
          {error && (
            <div className="mb-4 bg-danger/[0.08] border border-danger/25 text-danger text-sm rounded-control p-3">
              {error}
            </div>
          )}

          {factorVerificado ? (
            <div>
              <div className="flex items-center gap-2 text-brand mb-3">
                <ShieldCheck className="w-5 h-5" />
                <p className="font-medium text-ink">Verificación en dos pasos activada</p>
              </div>
              <p className="text-sm text-muted mb-4">
                Cada vez que inicies sesión te vamos a pedir un código de tu app autenticadora.
              </p>
              <button
                onClick={desactivar}
                disabled={desactivando}
                className="text-sm text-danger hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {desactivando ? 'Desactivando...' : 'Desactivar verificación en dos pasos'}
              </button>
            </div>
          ) : qr ? (
            <form onSubmit={verificarCodigo}>
              <p className="text-sm text-ink mb-3">
                Escanea este código con una app autenticadora (Google Authenticator, Authy, etc.):
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt="Código QR para verificación en dos pasos" className="w-48 h-48 mx-auto mb-3" />
              {secreto && (
                <p className="text-xs text-muted text-center mb-4 break-all">
                  ¿No puedes escanear? Código manual: <span className="font-mono">{secreto}</span>
                </p>
              )}
              <label className="text-sm block mb-4">
                <span className="block text-muted mb-1">Código de 6 dígitos</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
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
                Verificar y activar
              </button>
            </form>
          ) : (
            <div>
              <div className="flex items-center gap-2 text-muted mb-3">
                <Smartphone className="w-5 h-5" />
                <p className="font-medium text-ink">Sin verificación en dos pasos</p>
              </div>
              <p className="text-sm text-muted mb-4">
                Agrega una capa extra de seguridad: además de tu contraseña, se pedirá un código de tu
                teléfono al iniciar sesión.
              </p>
              <button
                onClick={iniciarEnrolamiento}
                disabled={enrolando}
                className="flex items-center gap-2 bg-brand hover:bg-brand-hover text-white px-4 py-2 rounded-control text-sm font-medium transition-colors
                  disabled:opacity-60 disabled:cursor-not-allowed
                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
              >
                {enrolando && <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />}
                Activar verificación en dos pasos
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
