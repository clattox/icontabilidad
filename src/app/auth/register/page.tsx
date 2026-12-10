'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { createClient } from '@/lib/supabase/client'
import { Loader2 } from 'lucide-react'
import type { TurnstileInstance } from '@marsidev/react-turnstile'
import { CaptchaTurnstile, CAPTCHA_ACTIVO } from '@/components/auth/CaptchaTurnstile'
import { CONTACTO_EMAIL, enlaceWhatsApp } from '@/lib/contacto'

export default function RegisterPage() {
  const router = useRouter()
  const [nombre, setNombre] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | undefined>()
  const captchaRef = useRef<TurnstileInstance>(null)
  const [cerrado, setCerrado] = useState<string | null>(null)

  async function consultarCierre(): Promise<string | null> {
    try {
      const res = await fetch('/api/registro/estado', { cache: 'no-store' })
      const data = await res.json()
      return data && data.abierto === false ? (data.mensaje as string) : null
    } catch {
      return null
    }
  }

  useEffect(() => {
    consultarCierre().then(setCerrado)
  }, [])

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres')
      setLoading(false)
      return
    }

    const supabase = createClient()
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { nombre },
        captchaToken,
      },
    })

    if (error) {
      // Si el registro está cerrado o sin cupos, Supabase solo responde un error genérico:
      // consultamos el estado para mostrar un mensaje claro.
      const cierre = await consultarCierre()
      if (cierre) {
        setCerrado(cierre)
      } else {
        setError(error.message)
      }
      setLoading(false)
      captchaRef.current?.reset()
      setCaptchaToken(undefined)
      return
    }

    // El trigger handle_new_user crea el perfil automáticamente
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
          <p className="text-gray-500 mt-1 text-sm">Crea tu cuenta de contador</p>
        </div>

        {/* Card */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
          <h2 className="text-xl font-semibold text-gray-900 mb-6">Crear cuenta</h2>

          {cerrado ? (
            <div className="space-y-4">
              <div role="status" className="bg-amber-50 border border-amber-200 text-amber-900 text-sm px-3.5 py-3 rounded-lg">
                {cerrado}
              </div>
              <p className="text-sm text-gray-700">
                Si quieres probar iContabilidad, escríbenos a{' '}
                <a href={`mailto:${CONTACTO_EMAIL}`} className="text-blue-600 hover:underline font-medium">
                  {CONTACTO_EMAIL}
                </a>{' '}
                o por WhatsApp.
              </p>
              <a
                href={enlaceWhatsApp()}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-green-600 hover:bg-green-700 text-white font-medium py-2.5 px-4 rounded-lg text-sm
                  transition-colors flex items-center justify-center gap-2
                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700"
              >
                Escribir por WhatsApp
                <span className="sr-only"> (se abre en una pestaña nueva)</span>
              </a>
            </div>
          ) : (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Nombre completo
              </label>
              <input
                type="text"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Juan Pérez González"
                required
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg text-sm
                  focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent
                  placeholder:text-gray-400"
              />
            </div>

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
                placeholder="Mínimo 8 caracteres"
                required
                minLength={8}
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
              disabled={loading || (CAPTCHA_ACTIVO && !captchaToken)}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400
                text-white font-medium py-2.5 px-4 rounded-lg text-sm
                transition-colors flex items-center justify-center gap-2 mt-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Creando cuenta...
                </>
              ) : (
                'Crear cuenta gratis'
              )}
            </button>
          </form>
          )}

          <p className="text-center text-sm text-gray-500 mt-6">
            ¿Ya tienes cuenta?{' '}
            <Link href="/auth/login" className="text-blue-600 hover:underline font-medium">
              Iniciar sesión
            </Link>
          </p>
        </div>

        <p className="text-center text-xs text-gray-400 mt-6">
          Prueba gratis por 30 días: hasta 3 empresas · Sin tarjeta de crédito
        </p>
      </div>
    </div>
  )
}
