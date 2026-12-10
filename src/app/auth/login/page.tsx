'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { createClient } from '@/lib/supabase/client'
import { Loader2 } from 'lucide-react'
import type { TurnstileInstance } from '@marsidev/react-turnstile'
import { CaptchaTurnstile, CAPTCHA_ACTIVO } from '@/components/auth/CaptchaTurnstile'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | undefined>()
  const captchaRef = useRef<TurnstileInstance>(null)

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const supabase = createClient()
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: { captchaToken },
    })

    if (error) {
      setError('Email o contraseña incorrectos')
      setLoading(false)
      captchaRef.current?.reset()
      setCaptchaToken(undefined)
      return
    }

    router.push('/dashboard')
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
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
          <p className="text-gray-500 mt-1 text-sm">Plataforma contable para Chile</p>
        </div>

        {/* Card */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
          <h2 className="text-xl font-semibold text-gray-900 mb-6">Iniciar sesión</h2>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Email
              </label>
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

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Contraseña
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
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

            <div className="text-right -mt-1">
              <Link href="/auth/recuperar" className="text-sm text-blue-600 hover:underline">
                ¿Olvidaste tu contraseña?
              </Link>
            </div>

            <CaptchaTurnstile ref={captchaRef} onToken={setCaptchaToken} />

            <button
              type="submit"
              disabled={loading || (CAPTCHA_ACTIVO && !captchaToken)}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400
                text-white font-medium py-2.5 px-4 rounded-lg text-sm
                transition-colors flex items-center justify-center gap-2 mt-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Ingresando...
                </>
              ) : (
                'Ingresar'
              )}
            </button>
          </form>

          <p className="text-center text-sm text-gray-500 mt-6">
            ¿Sin cuenta aún?{' '}
            <Link href="/auth/register" className="text-blue-600 hover:underline font-medium">
              Registrarse
            </Link>
          </p>
        </div>

        <p className="text-center text-xs text-gray-400 mt-6">
          © 2026 ClauNet · icontabilidad.claunet.cl
        </p>
      </div>
    </div>
  )
}
