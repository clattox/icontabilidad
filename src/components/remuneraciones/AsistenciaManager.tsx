'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Loader2, Plus, Clock } from 'lucide-react'
import { calcularHorasTrabajadas, calcularHorasExtraDia } from '@/lib/remuneraciones'
import { MESES } from '@/lib/utils'
import type { Empleado, Asistencia } from '@/types'

export default function AsistenciaManager({
  empresaId,
  empleado,
  anio,
  mes,
  asistencias,
  onCerrar,
}: {
  empresaId: string
  empleado: Empleado
  anio: number
  mes: number
  asistencias: Asistencia[]
  onCerrar: () => void
}) {
  const router = useRouter()
  const supabase = createClient()
  const [fecha, setFecha] = useState(
    `${anio}-${String(mes).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`
  )
  const [horaEntrada, setHoraEntrada] = useState('09:00')
  const [horaSalida, setHoraSalida] = useState('18:00')
  const [notas, setNotas] = useState('')
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const delMes = useMemo(
    () => asistencias.filter((a) => a.fecha.startsWith(`${anio}-${String(mes).padStart(2, '0')}`)).sort((a, b) => a.fecha.localeCompare(b.fecha)),
    [asistencias, anio, mes]
  )
  const totalHoras = delMes.reduce((acc, a) => acc + a.horas_trabajadas, 0)
  const totalExtra = delMes.reduce((acc, a) => acc + a.horas_extra, 0)

  async function agregarDia(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!fecha || !horaEntrada || !horaSalida) {
      setError('Ingresa la fecha, hora de entrada y hora de salida')
      return
    }
    const horasTrabajadas = calcularHorasTrabajadas(horaEntrada, horaSalida)
    const horasExtra = calcularHorasExtraDia(horasTrabajadas, empleado.horas_jornada_diaria)

    setCargando(true)
    const { error: err } = await supabase.from('asistencias').upsert(
      {
        empresa_id: empresaId,
        empleado_id: empleado.id,
        fecha,
        hora_entrada: horaEntrada,
        hora_salida: horaSalida,
        horas_trabajadas: horasTrabajadas,
        horas_extra: horasExtra,
        notas: notas.trim() || null,
      },
      { onConflict: 'empleado_id,fecha' }
    )
    setCargando(false)
    if (err) {
      setError(err.message)
      return
    }
    setNotas('')
    router.refresh()
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
          <Clock className="h-4 w-4 text-gray-400" />
          Asistencia de {empleado.nombre} · {MESES[mes - 1]} {anio}
        </h3>
        <button onClick={onCerrar} className="text-sm text-gray-500 hover:text-gray-700">
          Cerrar
        </button>
      </div>

      {!empleado.horas_jornada_diaria && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Este trabajador no tiene una jornada diaria configurada, así que no se calcularán horas
          extra automáticamente. Edítalo desde &quot;Editar trabajador&quot; para fijarla (ej: 8 horas/día).
        </p>
      )}

      <form onSubmit={agregarDia} className="flex flex-wrap items-end gap-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-500">Fecha</label>
          <input
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-500">Entrada</label>
          <input
            type="time"
            value={horaEntrada}
            onChange={(e) => setHoraEntrada(e.target.value)}
            className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-500">Salida</label>
          <input
            type="time"
            value={horaSalida}
            onChange={(e) => setHoraSalida(e.target.value)}
            className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
          />
        </div>
        <div className="flex-1 min-w-[140px]">
          <label className="mb-1 block text-xs font-medium text-gray-500">Notas (opcional)</label>
          <input
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={cargando}
          className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
        >
          {cargando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          {delMes.some((a) => a.fecha === fecha) ? 'Actualizar día' : 'Agregar día'}
        </button>
      </form>
      {error && <p className="text-xs text-red-600">{error}</p>}

      {delMes.length === 0 ? (
        <p className="text-gray-400 text-sm">Sin días registrados este mes</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-400 text-xs border-b border-gray-100">
                <th className="py-2 pr-3">Fecha</th>
                <th className="py-2 pr-3">Entrada</th>
                <th className="py-2 pr-3">Salida</th>
                <th className="py-2 pr-3 text-right">Horas trabajadas</th>
                <th className="py-2 text-right">Horas extra</th>
              </tr>
            </thead>
            <tbody>
              {delMes.map((a) => (
                <tr key={a.id} className="border-b border-gray-100 last:border-0">
                  <td className="py-2 pr-3 text-gray-700">{a.fecha}</td>
                  <td className="py-2 pr-3 text-gray-700">{a.hora_entrada}</td>
                  <td className="py-2 pr-3 text-gray-700">{a.hora_salida}</td>
                  <td className="py-2 pr-3 text-right text-gray-900">{a.horas_trabajadas}</td>
                  <td className={`py-2 text-right font-medium ${a.horas_extra > 0 ? 'text-blue-600' : 'text-gray-400'}`}>
                    {a.horas_extra > 0 ? a.horas_extra : '—'}
                  </td>
                </tr>
              ))}
              <tr className="bg-gray-50">
                <td className="py-2 pr-3 font-semibold text-gray-900" colSpan={3}>
                  Total del mes
                </td>
                <td className="py-2 pr-3 text-right font-semibold text-gray-900">{totalHoras}</td>
                <td className="py-2 text-right font-semibold text-blue-700">{totalExtra || '—'}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
