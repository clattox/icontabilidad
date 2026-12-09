'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import Image from 'next/image'
import { Loader2 } from 'lucide-react'

export default function ActualizarPasswordPage() {
  const router = useRouter()
  const [listo, setListo] = useState(false)
  const [sesionValida, setSesionValida] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmar, setConfirmar] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [exito, setExito] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSesionValida(!!session)
      setListo(true)
    })
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres')
      return
    }
    if (password !== confirmar) {
      setError('Las contraseñas no coinciden')
      return
    }

    setGuardando(true)
    const supabase = createClient()
    const { error: err } = await supabase.auth.updateUser({ password })
    setGuardando(false)

    if (err) {
      setError(err.message)
      return
    }

    setExito(true)
    setTimeout(() => {
      router.push('/dashboard')
      router.refresh()
    }, 1500)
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
          <p className="text-gray-500 mt-1 text-sm">Actualizar contraseña</p>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
          {!listo ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin motion-reduce:animate-none text-gray-400" />
            </div>
          ) : !sesionValida ? (
            <div className="text-center">
              <p className="text-gray-700 text-sm">
                Este enlace no es válido o ya expiró. Pide que te envíen uno nuevo e inténtalo de nuevo.
              </p>
            </div>
          ) : exito ? (
            <div className="text-center">
              <p className="text-gray-700 text-sm">Contraseña actualizada. Entrando...</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="text-xl font-semibold text-gray-900 mb-2">Elige tu nueva contraseña</h2>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Nueva contraseña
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
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Confirmar contraseña
                </label>
                <input
                  type="password"
                  value={confirmar}
                  onChange={(e) => setConfirmar(e.target.value)}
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

              <button
                type="submit"
                disabled={guardando}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400
                  text-white font-medium py-2.5 px-4 rounded-lg text-sm
                  transition-colors flex items-center justify-center gap-2 mt-2"
              >
                {guardando ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />
                    Guardando...
                  </>
                ) : (
                  'Guardar nueva contraseña'
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
