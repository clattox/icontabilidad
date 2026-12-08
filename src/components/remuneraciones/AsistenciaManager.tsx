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
    <div className="rounded-card border border-border bg-surface p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
          <Clock className="h-4 w-4 text-muted" />
          Asistencia de {empleado.nombre} · {MESES[mes - 1]} {anio}
        </h3>
        <button
          onClick={onCerrar}
          className="text-sm text-muted hover:text-ink
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
        >
          Cerrar
        </button>
      </div>

      {!empleado.horas_jornada_diaria && (
        <p className="text-xs text-warning bg-warning/[0.08] border border-warning/25 rounded-control px-3 py-2">
          Este trabajador no tiene una jornada diaria configurada, así que no se calcularán horas
          extra automáticamente. Edítalo desde &quot;Editar trabajador&quot; para fijarla (ej: 8 horas/día).
        </p>
      )}

      <form onSubmit={agregarDia} className="flex flex-wrap items-end gap-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-muted">Fecha</label>
          <input
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="rounded-control border border-border bg-surface text-ink px-2 py-1.5 text-sm
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted">Entrada</label>
          <input
            type="time"
            value={horaEntrada}
            onChange={(e) => setHoraEntrada(e.target.value)}
            className="rounded-control border border-border bg-surface text-ink px-2 py-1.5 text-sm
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted">Salida</label>
          <input
            type="time"
            value={horaSalida}
            onChange={(e) => setHoraSalida(e.target.value)}
            className="rounded-control border border-border bg-surface text-ink px-2 py-1.5 text-sm
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          />
        </div>
        <div className="flex-1 min-w-[140px]">
          <label className="mb-1 block text-xs font-medium text-muted">Notas (opcional)</label>
          <input
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            className="w-full rounded-control border border-border bg-surface text-ink px-2 py-1.5 text-sm
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          />
        </div>
        <button
          type="submit"
          disabled={cargando}
          className="inline-flex items-center gap-1.5 rounded-control bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
        >
          {cargando ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Plus className="h-4 w-4" />}
          {delMes.some((a) => a.fecha === fecha) ? 'Actualizar día' : 'Agregar día'}
        </button>
      </form>
      {error && <p className="text-xs text-danger">{error}</p>}

      {delMes.length === 0 ? (
        <p className="text-muted text-sm">Sin días registrados este mes</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted text-xs border-b border-border">
                <th className="py-2 pr-3">Fecha</th>
                <th className="py-2 pr-3">Entrada</th>
                <th className="py-2 pr-3">Salida</th>
                <th className="py-2 pr-3 text-right">Horas trabajadas</th>
                <th className="py-2 text-right">Horas extra</th>
              </tr>
            </thead>
            <tbody>
              {delMes.map((a) => (
                <tr key={a.id} className="border-b border-border last:border-0">
                  <td className="py-2 pr-3 text-ink">{a.fecha}</td>
                  <td className="py-2 pr-3 text-ink">{a.hora_entrada}</td>
                  <td className="py-2 pr-3 text-ink">{a.hora_salida}</td>
                  <td className="py-2 pr-3 text-right text-ink tabular-nums">{a.horas_trabajadas}</td>
                  <td className={`py-2 text-right font-medium tabular-nums ${a.horas_extra > 0 ? 'text-ink' : 'text-muted'}`}>
                    {a.horas_extra > 0 ? a.horas_extra : '—'}
                  </td>
                </tr>
              ))}
              <tr className="bg-background">
                <td className="py-2 pr-3 font-semibold text-ink" colSpan={3}>
                  Total del mes
                </td>
                <td className="py-2 pr-3 text-right font-semibold text-ink tabular-nums">{totalHoras}</td>
                <td className="py-2 text-right font-semibold text-ink tabular-nums">{totalExtra || '—'}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
