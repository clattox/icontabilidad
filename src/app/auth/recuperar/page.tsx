'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { createClient } from '@/lib/supabase/client'
import { Loader2 } from 'lucide-react'
import type { TurnstileInstance } from '@marsidev/react-turnstile'
import { CaptchaTurnstile, CAPTCHA_ACTIVO } from '@/components/auth/CaptchaTurnstile'

export default function RecuperarPage() {
  const [email, setEmail] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [captchaToken, setCaptchaToken] = useState<string | undefined>()
  const captchaRef = useRef<TurnstileInstance>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setEnviando(true)
    setError(null)

    const supabase = createClient()
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/api/auth/callback?next=/auth/actualizar-password`,
      captchaToken,
    })
    setEnviando(false)
    captchaRef.current?.reset()
    setCaptchaToken(undefined)

    // Si Supabase limita los envíos, avisamos. Cualquier otro caso se muestra
    // igual que un éxito, para no revelar qué correos tienen cuenta.
    if (err && (err.status === 429 || /rate limit/i.test(err.message))) {
      setError('Hiciste muchos intentos seguidos. Espera unos minutos e inténtalo de nuevo.')
      return
    }
    setEnviado(true)
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Image
            src="/nubi.png"
            alt="Nubi, la mascota de iContabilidad"
            width={160}
            height={106}
            priority
            className="mx-auto mb-3 block h-auto w-36"
          />
          <h1 className="text-2xl font-bold text-gray-900">iContabilidad</h1>
          <p className="text-gray-500 mt-1 text-sm">Recuperar contraseña</p>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
          {enviado ? (
            <div className="text-center space-y-3">
              <p className="text-gray-700 text-sm">
                Si el correo está registrado, te enviamos un enlace para elegir una contraseña nueva.
                Revisa también la carpeta de spam.
              </p>
              <Link href="/auth/login" className="inline-block text-sm text-blue-600 hover:underline font-medium">
                Volver a iniciar sesión
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="text-xl font-semibold text-gray-900 mb-2">¿Olvidaste tu contraseña?</h2>
              <p className="text-sm text-gray-500">
                Escribe tu correo y te enviaremos un enlace para elegir una nueva.
              </p>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="contador@ejemplo.cl"
                  required
                  className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg text-sm
                    focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent
                    placeholder:text-gray-400"
                />
              </div>

              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3.5 py-2.5 rounded-lg">
                  {error}
                </div>
              )}

              <CaptchaTurnstile ref={captchaRef} onToken={setCaptchaToken} />

              <button
                type="submit"
                disabled={enviando || (CAPTCHA_ACTIVO && !captchaToken)}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400
                  text-white font-medium py-2.5 px-4 rounded-lg text-sm
                  transition-colors flex items-center justify-center gap-2 mt-2"
              >
                {enviando ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />
                    Enviando...
                  </>
                ) : (
                  'Enviar enlace'
                )}
              </button>

              <p className="text-center text-sm text-gray-500 pt-2">
                <Link href="/auth/login" className="text-blue-600 hover:underline font-medium">
                  Volver a iniciar sesión
                </Link>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
