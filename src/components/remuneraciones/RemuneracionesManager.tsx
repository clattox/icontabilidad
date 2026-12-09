'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { formatCLP, MESES, mensajeErrorGuardado } from '@/lib/utils'
import { TASAS_DEFAULT, calcularLiquidacion, type DatosLiquidacion } from '@/lib/remuneraciones'
import { Plus, Loader2, Pencil, Printer, AlertTriangle, Users, Clock } from 'lucide-react'
import AsistenciaManager from './AsistenciaManager'
import type { Empleado, Liquidacion, Asistencia } from '@/types'

const FORM_EMPLEADO_VACIO = {
  rut: '',
  nombre: '',
  cargo: '',
  sueldo_base: '',
  afp: '',
  salud: '',
  fecha_ingreso: '',
  horas_jornada_diaria: '',
}

function formLiqVacio(t: { afp: number; salud: number; cesantia: number }): Record<string, string> {
  return {
    sueldoBase: '',
    gratificacion: '0',
    horasExtra: '0',
    bonos: '0',
    bonosNoImponibles: '0',
    porcentajeAfp: String(t.afp),
    porcentajeSalud: String(t.salud),
    porcentajeCesantia: String(t.cesantia),
    impuestoUnico: '0',
    otrosDescuentos: '0',
  }
}

export default function RemuneracionesManager({
  empresaId,
  empresaNombre,
  periodoId,
  anio,
  empleados,
  liquidaciones,
  asistencias,
  mesInicial,
  tasas = TASAS_DEFAULT,
}: {
  empresaId: string
  empresaNombre: string
  periodoId: string
  anio: number
  empleados: Empleado[]
  liquidaciones: Liquidacion[]
  asistencias: Asistencia[]
  mesInicial: number
  /** Tasas previsionales por defecto (parámetros tributarios). */
  tasas?: { afp: number; salud: number; cesantia: number }
}) {
  const router = useRouter()
  const supabase = createClient()
  const [mes, setMes] = useState(mesInicial)
  const [showFormEmpleado, setShowFormEmpleado] = useState(false)
  const [formEmpleado, setFormEmpleado] = useState(FORM_EMPLEADO_VACIO)
  const [editandoEmpleadoId, setEditandoEmpleadoId] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [empleadoLiqActivo, setEmpleadoLiqActivo] = useState<string | null>(null)
  const [formLiq, setFormLiq] = useState<Record<string, string>>(() => formLiqVacio(tasas))
  const [liqIdEditando, setLiqIdEditando] = useState<string | null>(null)

  const [verLiqId, setVerLiqId] = useState<string | null>(null)
  const [empleadoAsistActivo, setEmpleadoAsistActivo] = useState<string | null>(null)
  const [valorHoraExtra, setValorHoraExtra] = useState('')

  const asistenciasPorEmpleado = useMemo(() => {
    const mapa = new Map<string, Asistencia[]>()
    for (const a of asistencias) {
      const lista = mapa.get(a.empleado_id) ?? []
      lista.push(a)
      mapa.set(a.empleado_id, lista)
    }
    return mapa
  }, [asistencias])

  function horasExtraDelMes(empleadoId: string): number {
    return (asistenciasPorEmpleado.get(empleadoId) ?? [])
      .filter((a) => a.fecha.startsWith(`${anio}-${String(mes).padStart(2, '0')}`))
      .reduce((acc, a) => acc + a.horas_extra, 0)
  }

  const liqPorEmpleado = useMemo(() => {
    const mapa = new Map<string, Liquidacion>()
    for (const l of liquidaciones) {
      if (l.mes === mes) mapa.set(l.empleado_id, l)
    }
    return mapa
  }, [liquidaciones, mes])

  function abrirFormEmpleado(emp?: Empleado) {
    if (emp) {
      setFormEmpleado({
        rut: emp.rut,
        nombre: emp.nombre,
        cargo: emp.cargo ?? '',
        sueldo_base: String(emp.sueldo_base || ''),
        afp: emp.afp ?? '',
        salud: emp.salud ?? '',
        fecha_ingreso: emp.fecha_ingreso ?? '',
        horas_jornada_diaria: emp.horas_jornada_diaria != null ? String(emp.horas_jornada_diaria) : '',
      })
      setEditandoEmpleadoId(emp.id)
    } else {
      setFormEmpleado(FORM_EMPLEADO_VACIO)
      setEditandoEmpleadoId(null)
    }
    setShowFormEmpleado(true)
    setError(null)
  }

  async function guardarEmpleado(e: React.FormEvent) {
    e.preventDefault()
    if (!formEmpleado.rut.trim() || !formEmpleado.nombre.trim()) {
      setError('Ingresa al menos el RUT y el nombre del trabajador')
      return
    }
    setError(null)
    setCargando(true)
    const datos = {
      rut: formEmpleado.rut.trim(),
      nombre: formEmpleado.nombre.trim(),
      cargo: formEmpleado.cargo.trim() || null,
      sueldo_base: Number(formEmpleado.sueldo_base) || 0,
      afp: formEmpleado.afp.trim() || null,
      salud: formEmpleado.salud.trim() || null,
      fecha_ingreso: formEmpleado.fecha_ingreso || null,
      horas_jornada_diaria: formEmpleado.horas_jornada_diaria ? Number(formEmpleado.horas_jornada_diaria) : null,
    }
    const { error: err } = editandoEmpleadoId
      ? await supabase.from('empleados').update(datos).eq('id', editandoEmpleadoId)
      : await supabase.from('empleados').insert({ ...datos, empresa_id: empresaId })
    setCargando(false)
    if (err) {
      setError(mensajeErrorGuardado(err, err.message))
      return
    }
    setShowFormEmpleado(false)
    setEditandoEmpleadoId(null)
    router.refresh()
  }

  function abrirFormLiquidacion(emp: Empleado) {
    const existente = liqPorEmpleado.get(emp.id)
    if (existente) {
      setFormLiq({
        sueldoBase: String(existente.sueldo_base),
        gratificacion: String(existente.gratificacion),
        horasExtra: String(existente.horas_extra),
        bonos: String(existente.bonos),
        bonosNoImponibles: String(existente.bonos_no_imponibles),
        porcentajeAfp: String(existente.porcentaje_afp),
        porcentajeSalud: String(existente.porcentaje_salud),
        porcentajeCesantia: String(existente.porcentaje_cesantia),
        impuestoUnico: String(existente.impuesto_unico),
        otrosDescuentos: String(existente.otros_descuentos),
      })
      setLiqIdEditando(existente.id)
    } else {
      setFormLiq({ ...formLiqVacio(tasas), sueldoBase: String(emp.sueldo_base || '') })
      setLiqIdEditando(null)
    }
    setEmpleadoLiqActivo(emp.id)
    setValorHoraExtra('')
    setError(null)
  }

  function aplicarHorasExtra(empleadoId: string) {
    const horas = horasExtraDelMes(empleadoId)
    const valor = Number(valorHoraExtra) || 0
    setFormLiq((f) => ({ ...f, horasExtra: String(Math.round(horas * valor)) }))
  }

  function datosLiqDesdeForm(): DatosLiquidacion {
    return {
      sueldoBase: Number(formLiq.sueldoBase) || 0,
      gratificacion: Number(formLiq.gratificacion) || 0,
      horasExtra: Number(formLiq.horasExtra) || 0,
      bonos: Number(formLiq.bonos) || 0,
      bonosNoImponibles: Number(formLiq.bonosNoImponibles) || 0,
      porcentajeAfp: Number(formLiq.porcentajeAfp) || 0,
      porcentajeSalud: Number(formLiq.porcentajeSalud) || 0,
      porcentajeCesantia: Number(formLiq.porcentajeCesantia) || 0,
      impuestoUnico: Number(formLiq.impuestoUnico) || 0,
      otrosDescuentos: Number(formLiq.otrosDescuentos) || 0,
    }
  }

  const resultadoPreview = useMemo(() => calcularLiquidacion(datosLiqDesdeForm()), [formLiq])

  async function guardarLiquidacion(empleadoId: string) {
    setCargando(true)
    setError(null)
    const d = datosLiqDesdeForm()
    const r = calcularLiquidacion(d)
    const datos = {
      empresa_id: empresaId,
      empleado_id: empleadoId,
      periodo_id: periodoId,
      mes,
      sueldo_base: d.sueldoBase,
      gratificacion: d.gratificacion,
      horas_extra: d.horasExtra,
      bonos: d.bonos,
      bonos_no_imponibles: d.bonosNoImponibles,
      total_haberes: r.totalHaberes,
      porcentaje_afp: d.porcentajeAfp,
      monto_afp: r.montoAfp,
      porcentaje_salud: d.porcentajeSalud,
      monto_salud: r.montoSalud,
      porcentaje_cesantia: d.porcentajeCesantia,
      monto_cesantia: r.montoCesantia,
      impuesto_unico: d.impuestoUnico,
      otros_descuentos: d.otrosDescuentos,
      total_descuentos: r.totalDescuentos,
      liquido_a_pago: r.liquidoAPago,
    }
    const { error: err } = liqIdEditando
      ? await supabase.from('liquidaciones').update(datos).eq('id', liqIdEditando)
      : await supabase.from('liquidaciones').upsert(datos, { onConflict: 'empleado_id,periodo_id,mes' })
    setCargando(false)
    if (err) {
      setError(mensajeErrorGuardado(err, err.message))
      return
    }
    setEmpleadoLiqActivo(null)
    router.refresh()
  }

  const liqAVer = verLiqId ? liquidaciones.find((l) => l.id === verLiqId) : null
  const empleadoAVer = liqAVer ? empleados.find((e) => e.id === liqAVer.empleado_id) : null

  return (
    <div className="space-y-6">
      {liqAVer && empleadoAVer && (
        <LiquidacionImprimible
          empresaNombre={empresaNombre}
          empleado={empleadoAVer}
          liquidacion={liqAVer}
          mes={mes}
          anio={anio}
          onCerrar={() => setVerLiqId(null)}
        />
      )}

      <div className={liqAVer ? 'hidden' : 'space-y-6'}>
        <div className="flex items-start gap-2 rounded-card border border-warning/25 bg-warning/[0.08] p-4 text-sm text-warning">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Cálculo informativo y simplificado. Las tasas de AFP, salud y seguro de cesantía son
            editables — verifica las que corresponden a cada trabajador. El impuesto único debe
            ingresarse manualmente (por ejemplo, desde el simulador de Previred), ya que sus tramos
            cambian cada mes según la UTM.
          </span>
        </div>

        {/* Selector de mes */}
        <div className="flex flex-wrap gap-1.5">
          {MESES.map((nombre, i) => {
            const numero = i + 1
            const tieneDatos = liquidaciones.some((l) => l.mes === numero)
            return (
              <button
                key={numero}
                onClick={() => setMes(numero)}
                className={`px-3 py-1.5 rounded-control text-xs font-medium transition-colors
                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)] ${
                  mes === numero
                    ? 'bg-brand text-white'
                    : tieneDatos
                      ? 'bg-surface border border-border text-ink font-medium hover:bg-background'
                      : 'bg-surface border border-border text-muted hover:bg-background'
                }`}
              >
                {nombre.slice(0, 3)}
              </button>
            )
          })}
        </div>

        {error && (
          <div className="rounded-control border border-danger/25 bg-danger/[0.08] p-3 text-sm text-danger">{error}</div>
        )}

        {/* Empleados */}
        <div className="bg-surface rounded-card border border-border overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-muted" />
              <h2 className="font-semibold text-ink text-sm">
                Trabajadores · {MESES[mes - 1]} {anio}
              </h2>
            </div>
            <button
              onClick={() => abrirFormEmpleado()}
              className="inline-flex items-center gap-1.5 rounded-control bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover
                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
            >
              <Plus className="h-3.5 w-3.5" />
              Agregar trabajador
            </button>
          </div>

          {empleados.length === 0 ? (
            <p className="text-muted text-sm px-5 py-6">Aún no tienes trabajadores registrados</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted text-xs border-b border-border">
                    <th className="px-5 py-2 font-medium">Nombre</th>
                    <th className="px-3 py-2 font-medium">RUT</th>
                    <th className="px-3 py-2 font-medium">Cargo</th>
                    <th className="px-3 py-2 font-medium text-right">Sueldo base</th>
                    <th className="px-3 py-2 font-medium text-right">Líquido del mes</th>
                    <th className="px-5 py-2 font-medium text-right"></th>
                  </tr>
                </thead>
                <tbody>
                  {empleados.map((emp) => {
                    const liq = liqPorEmpleado.get(emp.id)
                    const horasExtraMes = horasExtraDelMes(emp.id)
                    return (
                      <tr key={emp.id} className="border-b border-border last:border-0 hover:bg-background">
                        <td className="px-5 py-2.5 text-ink font-medium">{emp.nombre}</td>
                        <td className="px-3 py-2.5 text-muted">{emp.rut}</td>
                        <td className="px-3 py-2.5 text-muted">{emp.cargo || '—'}</td>
                        <td className="px-3 py-2.5 text-right text-ink tabular-nums">{formatCLP(emp.sueldo_base)}</td>
                        <td className="px-3 py-2.5 text-right font-medium text-ink tabular-nums">
                          {liq ? formatCLP(liq.liquido_a_pago) : '—'}
                        </td>
                        <td className="px-5 py-2.5 text-right">
                          <div className="flex items-center justify-end gap-3">
                            <button
                              onClick={() =>
                                setEmpleadoAsistActivo(empleadoAsistActivo === emp.id ? null : emp.id)
                              }
                              className={`relative text-muted hover:text-brand
                                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)] ${
                                empleadoAsistActivo === emp.id ? 'text-brand' : ''
                              }`}
                              title="Registrar asistencia"
                            >
                              <Clock className="h-3.5 w-3.5" />
                              {horasExtraMes > 0 && (
                                <span className="absolute -right-1.5 -top-1.5 rounded-full bg-brand px-1 text-[9px] font-medium text-white">
                                  {horasExtraMes}h
                                </span>
                              )}
                            </button>
                            <button
                              onClick={() => abrirFormEmpleado(emp)}
                              className="text-muted hover:text-brand
                                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                              title="Editar trabajador"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            {liq && (
                              <button
                                onClick={() => setVerLiqId(liq.id)}
                                className="text-muted hover:text-brand
                                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                                title="Ver / imprimir liquidación"
                              >
                                <Printer className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              onClick={() => abrirFormLiquidacion(emp)}
                              className="rounded-control bg-brand px-2.5 py-1 text-xs font-medium text-white hover:bg-brand-hover
                                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                            >
                              {liq ? 'Editar liquidación' : 'Generar liquidación'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {empleadoAsistActivo &&
          (() => {
            const emp = empleados.find((e) => e.id === empleadoAsistActivo)
            if (!emp) return null
            return (
              <AsistenciaManager
                empresaId={empresaId}
                empleado={emp}
                anio={anio}
                mes={mes}
                asistencias={asistenciasPorEmpleado.get(emp.id) ?? []}
                onCerrar={() => setEmpleadoAsistActivo(null)}
              />
            )
          })()}

        {showFormEmpleado && (
          <form
            onSubmit={guardarEmpleado}
            className="rounded-card border border-border bg-surface p-4 space-y-3"
          >
            <h3 className="text-sm font-semibold text-ink">
              {editandoEmpleadoId ? 'Editar trabajador' : 'Nuevo trabajador'}
            </h3>
            <div className="flex flex-wrap gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">RUT</label>
                <input
                  value={formEmpleado.rut}
                  onChange={(e) => setFormEmpleado((f) => ({ ...f, rut: e.target.value }))}
                  className="w-32 rounded-control border border-border bg-surface text-ink px-2 py-1.5 text-sm
                    focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                  placeholder="12.345.678-9"
                />
              </div>
              <div className="flex-1 min-w-[160px]">
                <label className="mb-1 block text-xs font-medium text-muted">Nombre completo</label>
                <input
                  value={formEmpleado.nombre}
                  onChange={(e) => setFormEmpleado((f) => ({ ...f, nombre: e.target.value }))}
                  className="w-full rounded-control border border-border bg-surface text-ink px-2 py-1.5 text-sm
                    focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Cargo</label>
                <input
                  value={formEmpleado.cargo}
                  onChange={(e) => setFormEmpleado((f) => ({ ...f, cargo: e.target.value }))}
                  className="w-36 rounded-control border border-border bg-surface text-ink px-2 py-1.5 text-sm
                    focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Sueldo base</label>
                <input
                  type="number"
                  value={formEmpleado.sueldo_base}
                  onChange={(e) => setFormEmpleado((f) => ({ ...f, sueldo_base: e.target.value }))}
                  className="w-32 rounded-control border border-border bg-surface text-ink px-2 py-1.5 text-sm
                    focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">AFP</label>
                <input
                  value={formEmpleado.afp}
                  onChange={(e) => setFormEmpleado((f) => ({ ...f, afp: e.target.value }))}
                  className="w-32 rounded-control border border-border bg-surface text-ink px-2 py-1.5 text-sm
                    focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                  placeholder="Ej: Habitat"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Salud</label>
                <input
                  value={formEmpleado.salud}
                  onChange={(e) => setFormEmpleado((f) => ({ ...f, salud: e.target.value }))}
                  className="w-32 rounded-control border border-border bg-surface text-ink px-2 py-1.5 text-sm
                    focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                  placeholder="Ej: Fonasa"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Fecha ingreso</label>
                <input
                  type="date"
                  value={formEmpleado.fecha_ingreso}
                  onChange={(e) => setFormEmpleado((f) => ({ ...f, fecha_ingreso: e.target.value }))}
                  className="rounded-control border border-border bg-surface text-ink px-2 py-1.5 text-sm
                    focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Jornada diaria (hrs)</label>
                <input
                  type="number"
                  step="0.5"
                  value={formEmpleado.horas_jornada_diaria}
                  onChange={(e) => setFormEmpleado((f) => ({ ...f, horas_jornada_diaria: e.target.value }))}
                  className="w-28 rounded-control border border-border bg-surface text-ink px-2 py-1.5 text-sm
                    focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                  placeholder="Ej: 8"
                />
              </div>
              <div className="flex items-end gap-2">
                <button
                  type="submit"
                  disabled={cargando}
                  className="inline-flex items-center gap-1.5 rounded-control bg-brand px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50
                    focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                >
                  {cargando ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : 'Guardar'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowFormEmpleado(false)}
                  className="text-sm text-muted hover:text-ink
                    focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </form>
        )}

        {empleadoLiqActivo && (
          <div className="rounded-card border border-border bg-surface p-4 space-y-4">
            <h3 className="text-sm font-semibold text-ink">
              Liquidación de {empleados.find((e) => e.id === empleadoLiqActivo)?.nombre} · {MESES[mes - 1]} {anio}
            </h3>

            <div>
              <p className="mb-2 text-xs font-semibold text-muted">Haberes</p>
              <div className="flex flex-wrap gap-3">
                <CampoNumero label="Sueldo base" value={formLiq.sueldoBase} onChange={(v) => setFormLiq((f) => ({ ...f, sueldoBase: v }))} />
                <CampoNumero label="Gratificación" value={formLiq.gratificacion} onChange={(v) => setFormLiq((f) => ({ ...f, gratificacion: v }))} />
                <CampoNumero label="Horas extra" value={formLiq.horasExtra} onChange={(v) => setFormLiq((f) => ({ ...f, horasExtra: v }))} />
                <CampoNumero label="Bonos imponibles" value={formLiq.bonos} onChange={(v) => setFormLiq((f) => ({ ...f, bonos: v }))} />
                <CampoNumero label="Bonos no imponibles" value={formLiq.bonosNoImponibles} onChange={(v) => setFormLiq((f) => ({ ...f, bonosNoImponibles: v }))} />
              </div>
              {horasExtraDelMes(empleadoLiqActivo) > 0 && (
                <div className="mt-3 flex flex-wrap items-end gap-3 rounded-control bg-background border border-border p-3">
                  <p className="text-xs text-ink w-full">
                    Según la asistencia registrada, este trabajador tiene{' '}
                    <strong>{horasExtraDelMes(empleadoLiqActivo)} horas extra</strong> este mes. El Código
                    del Trabajo exige un recargo mínimo del 50% sobre el valor de la hora ordinaria —
                    ingresa el valor de la hora extra (ya con el recargo) para convertirlo a monto.
                  </p>
                  <CampoNumero
                    label="Valor hora extra ($)"
                    value={valorHoraExtra}
                    onChange={setValorHoraExtra}
                  />
                  <button
                    type="button"
                    onClick={() => aplicarHorasExtra(empleadoLiqActivo)}
                    className="whitespace-nowrap rounded-control bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover
                      focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                  >
                    Usar en Horas extra
                  </button>
                </div>
              )}
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-muted">Descuentos</p>
              <div className="flex flex-wrap gap-3">
                <CampoNumero label="% AFP" value={formLiq.porcentajeAfp} onChange={(v) => setFormLiq((f) => ({ ...f, porcentajeAfp: v }))} ancho="w-20" />
                <CampoNumero label="% Salud" value={formLiq.porcentajeSalud} onChange={(v) => setFormLiq((f) => ({ ...f, porcentajeSalud: v }))} ancho="w-20" />
                <CampoNumero label="% Seguro cesantía" value={formLiq.porcentajeCesantia} onChange={(v) => setFormLiq((f) => ({ ...f, porcentajeCesantia: v }))} ancho="w-24" />
                <CampoNumero label="Impuesto único" value={formLiq.impuestoUnico} onChange={(v) => setFormLiq((f) => ({ ...f, impuestoUnico: v }))} />
                <CampoNumero label="Otros descuentos" value={formLiq.otrosDescuentos} onChange={(v) => setFormLiq((f) => ({ ...f, otrosDescuentos: v }))} />
              </div>
            </div>

            <div className="rounded-control bg-background p-4 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
              <div>
                <p className="text-xs text-muted">Total haberes</p>
                <p className="font-semibold text-ink tabular-nums">{formatCLP(resultadoPreview.totalHaberes)}</p>
              </div>
              <div>
                <p className="text-xs text-muted">Total descuentos</p>
                <p className="font-semibold text-ink tabular-nums">{formatCLP(resultadoPreview.totalDescuentos)}</p>
              </div>
              <div>
                <p className="text-xs text-muted">AFP + Salud + Cesantía</p>
                <p className="font-semibold text-ink tabular-nums">
                  {formatCLP(resultadoPreview.montoAfp + resultadoPreview.montoSalud + resultadoPreview.montoCesantia)}
                </p>
              </div>
              <div>
                <p className="text-xs text-brand">Líquido a pago</p>
                <p className="font-bold text-brand tabular-nums">{formatCLP(resultadoPreview.liquidoAPago)}</p>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => guardarLiquidacion(empleadoLiqActivo)}
                disabled={cargando}
                className="inline-flex items-center gap-1.5 rounded-control bg-brand px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50
                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
              >
                {cargando ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : 'Guardar liquidación'}
              </button>
              <button
                onClick={() => setEmpleadoLiqActivo(null)}
                className="text-sm text-muted hover:text-ink
                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function CampoNumero({
  label,
  value,
  onChange,
  ancho = 'w-32',
}: {
  label: string
  value: string
  onChange: (v: string) => void
  ancho?: string
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-muted">{label}</label>
      <input
        type="number"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${ancho} rounded-control border border-border bg-surface text-ink px-2 py-1.5 text-sm
          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]`}
      />
    </div>
  )
}

function LiquidacionImprimible({
  empresaNombre,
  empleado,
  liquidacion,
  mes,
  anio,
  onCerrar,
}: {
  empresaNombre: string
  empleado: Empleado
  liquidacion: Liquidacion
  mes: number
  anio: number
  onCerrar: () => void
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <button
          onClick={onCerrar}
          className="text-sm text-muted hover:text-ink
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
        >
          ← Volver
        </button>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-control bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
        >
          <Printer className="h-4 w-4" />
          Imprimir / PDF
        </button>
      </div>

      <div className="bg-surface rounded-card border border-border p-8 text-sm max-w-2xl">
        <div className="text-center mb-6">
          <p className="font-semibold text-ink text-base">LIQUIDACIÓN DE SUELDO</p>
          <p className="text-muted">
            {MESES[mes - 1]} {anio}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-1 mb-6 text-ink">
          <p><span className="text-muted">Empleador:</span> {empresaNombre}</p>
          <p><span className="text-muted">Trabajador:</span> {empleado.nombre}</p>
          <p><span className="text-muted">RUT:</span> {empleado.rut}</p>
          <p><span className="text-muted">Cargo:</span> {empleado.cargo || '—'}</p>
        </div>

        <div className="grid grid-cols-2 gap-6">
          <div>
            <p className="font-semibold text-ink mb-2 border-b border-border pb-1">Haberes</p>
            <Fila label="Sueldo base" valor={liquidacion.sueldo_base} />
            <Fila label="Gratificación" valor={liquidacion.gratificacion} />
            <Fila label="Horas extra" valor={liquidacion.horas_extra} />
            <Fila label="Bonos imponibles" valor={liquidacion.bonos} />
            <Fila label="Bonos no imponibles" valor={liquidacion.bonos_no_imponibles} />
            <Fila label="Total haberes" valor={liquidacion.total_haberes} negrita />
          </div>
          <div>
            <p className="font-semibold text-ink mb-2 border-b border-border pb-1">Descuentos</p>
            <Fila label={`AFP (${liquidacion.porcentaje_afp}%)`} valor={liquidacion.monto_afp} />
            <Fila label={`Salud (${liquidacion.porcentaje_salud}%)`} valor={liquidacion.monto_salud} />
            <Fila label={`Seguro cesantía (${liquidacion.porcentaje_cesantia}%)`} valor={liquidacion.monto_cesantia} />
            <Fila label="Impuesto único" valor={liquidacion.impuesto_unico} />
            <Fila label="Otros descuentos" valor={liquidacion.otros_descuentos} />
            <Fila label="Total descuentos" valor={liquidacion.total_descuentos} negrita />
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <div className="rounded-control bg-background px-5 py-3 text-right">
            <p className="text-xs text-brand">Líquido a pago</p>
            <p className="text-lg font-bold text-brand tabular-nums">{formatCLP(liquidacion.liquido_a_pago)}</p>
          </div>
        </div>

        <p className="mt-8 text-xs text-muted">
          Documento generado por iContabilidad. Cálculo informativo — verifica las tasas previsionales
          y el impuesto único vigentes antes de usarlo como liquidación oficial.
        </p>
      </div>
    </div>
  )
}

function Fila({ label, valor, negrita }: { label: string; valor: number; negrita?: boolean }) {
  return (
    <div className={`flex justify-between py-1 tabular-nums ${negrita ? 'border-t border-border mt-1 pt-2 font-semibold text-ink' : 'text-muted'}`}>
      <span>{label}</span>
      <span className={negrita ? '' : 'text-ink'}>{formatCLP(valor)}</span>
    </div>
  )
}
