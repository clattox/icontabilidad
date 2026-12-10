'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { formatRut, validarRut, mensajeErrorGuardado } from '@/lib/utils'

export default function NuevaEmpresaPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState({
    rut: '',
    razon_social: '',
    giro: '',
    direccion: '',
    ciudad: '',
    codigo: '',
  })

  function handleRutChange(e: React.ChangeEvent<HTMLInputElement>) {
    const formatted = formatRut(e.target.value)
    setForm((f) => ({ ...f, rut: formatted }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    // Validar RUT
    const rutLimpio = form.rut.replace(/[^0-9kK]/g, '')
    if (!validarRut(rutLimpio)) {
      setError('El RUT ingresado no es válido')
      return
    }

    setLoading(true)
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()

    // Verificar límite antes de insertar
    const { count } = await supabase
      .from('empresas')
      .select('*', { count: 'exact', head: true })
      .eq('activa', true)
      .eq('contador_id', user!.id)

    const { data: perfil } = await supabase
      .from('perfiles')
      .select('max_empresas')
      .eq('id', user!.id)
      .single()

    if (count !== null && count >= (perfil?.max_empresas ?? 2)) {
      setError('Alcanzaste el límite de empresas de tu plan. Actualiza para agregar más.')
      setLoading(false)
      return
    }

    const { error: insertError } = await supabase.from('empresas').insert({
      rut: form.rut,
      razon_social: form.razon_social,
      giro: form.giro || null,
      direccion: form.direccion || null,
      ciudad: form.ciudad || null,
      codigo: form.codigo || null,
      contador_id: user!.id,
    })

    if (insertError) {
      if (insertError.code === '23505') {
        setError('Ya tienes una empresa registrada con ese RUT')
      } else {
        setError(mensajeErrorGuardado(insertError, 'Error al guardar. Inténtalo de nuevo.'))
      }
      setLoading(false)
      return
    }

    // Crear el período del año actual automáticamente
    const { data: empresa } = await supabase
      .from('empresas')
      .select('id')
      .eq('rut', form.rut)
      .single()

    if (empresa) {
      await supabase.from('periodos').insert({
        empresa_id: empresa.id,
        anio: new Date().getFullYear(),
      })
    }

    router.push('/dashboard')
    router.refresh()
  }

  return (
    <div className="max-w-2xl mx-auto">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-2 rounded-control border border-brand bg-brand px-5 py-2.5
          text-base font-semibold text-white shadow-sm hover:bg-brand-hover hover:shadow transition mb-6
          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
      >
        <ArrowLeft className="w-5 h-5" />
        Volver al inicio
      </Link>

      <div className="bg-white rounded-2xl border border-gray-200 p-8">
        <h1 className="text-xl font-bold text-gray-900 mb-6">Nueva Empresa</h1>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* RUT */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                RUT <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={form.rut}
                onChange={handleRutChange}
                placeholder="12.345.678-9"
                required
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg text-sm
                  focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Código interno
              </label>
              <input
                type="text"
                value={form.codigo}
                onChange={(e) => setForm((f) => ({ ...f, codigo: e.target.value }))}
                placeholder="Ej: EMP001"
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg text-sm
                  focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          </div>

          {/* Razón social */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              Razón Social <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={form.razon_social}
              onChange={(e) => setForm((f) => ({ ...f, razon_social: e.target.value }))}
              placeholder="Comercial Los Pinos Ltda."
              required
              className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg text-sm
                focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          {/* Giro */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              Giro comercial
            </label>
            <input
              type="text"
              value={form.giro}
              onChange={(e) => setForm((f) => ({ ...f, giro: e.target.value }))}
              placeholder="Venta al por menor de mercaderías"
              className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg text-sm
                focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          {/* Dirección y Ciudad */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Dirección
              </label>
              <input
                type="text"
                value={form.direccion}
                onChange={(e) => setForm((f) => ({ ...f, direccion: e.target.value }))}
                placeholder="Calle Principal 123"
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg text-sm
                  focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Ciudad
              </label>
              <input
                type="text"
                value={form.ciudad}
                onChange={(e) => setForm((f) => ({ ...f, ciudad: e.target.value }))}
                placeholder="Cañete"
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg text-sm
                  focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3.5 py-2.5 rounded-lg">
              {error}
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <Link
              href="/dashboard"
              className="flex-1 text-center border border-gray-300 hover:bg-gray-50
                text-gray-700 py-2.5 rounded-lg text-sm font-medium transition-colors"
            >
              Cancelar
            </Link>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400
                text-white py-2.5 rounded-lg text-sm font-medium transition-colors
                flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Guardando...
                </>
              ) : (
                'Guardar empresa'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
