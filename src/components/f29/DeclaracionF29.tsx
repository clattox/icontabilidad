'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { formatCLP, mensajeErrorGuardado } from '@/lib/utils'
import type { F29Declarado } from '@/types'

export interface ValoresF29 {
  base_imponible: number
  debito_fiscal: number
  credito_fiscal: number
  remanente_anterior: number
  iva_a_pagar: number
  remanente_nuevo: number
  ppm_tasa: number | null
  ppm_monto: number
}

const CAMPOS: { clave: keyof ValoresF29; etiqueta: string }[] = [
  { clave: 'base_imponible', etiqueta: 'Base imponible' },
  { clave: 'debito_fiscal', etiqueta: 'Débito fiscal' },
  { clave: 'credito_fiscal', etiqueta: 'Crédito fiscal' },
  { clave: 'iva_a_pagar', etiqueta: 'IVA a pagar' },
  { clave: 'remanente_nuevo', etiqueta: 'Remanente' },
  { clave: 'ppm_monto', etiqueta: 'PPM' },
]

export default function DeclaracionF29({
  empresaId,
  periodoId,
  mes,
  mesNombre,
  anio,
  actual,
  declarado,
}: {
  empresaId: string
  periodoId: string
  mes: number
  mesNombre: string
  anio: number
  actual: ValoresF29
  declarado: F29Declarado | null
}) {
  const router = useRouter()
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function marcar() {
    if (
      !confirm(
        `¿Marcar el F29 de ${mesNombre} ${anio} como declarado?\n\n` +
          'Se guardan los valores actuales como respaldo de lo que presentaste. No se declara nada en el SII: es un control interno. ' +
          'Después, si cambias documentos de este mes, verás un aviso de que el F29 ya fue declarado. Puedes reabrir el mes cuando quieras.'
      )
    )
      return
    setCargando(true)
    setError(null)
    const { error: err } = await createClient()
      .from('f29_declarados')
      .insert({ empresa_id: empresaId, periodo_id: periodoId, mes, ...actual })
    setCargando(false)
    if (err) return setError(mensajeErrorGuardado(err, 'No se pudo marcar el mes como declarado.'))
    router.refresh()
  }

  async function reabrir() {
    if (
      !confirm(
        `¿Reabrir ${mesNombre} ${anio}?\n\nSe elimina el respaldo de lo declarado y vuelven los avisos de F29 para este mes. ` +
          'Hazlo solo si necesitas corregir datos, y recuerda que si ya presentaste el F29 al SII corresponde una declaración rectificatoria.'
      )
    )
      return
    setCargando(true)
    setError(null)
    const { error: err } = await createClient().from('f29_declarados').delete().eq('periodo_id', periodoId).eq('mes', mes)
    setCargando(false)
    if (err) return setError(mensajeErrorGuardado(err, 'No se pudo reabrir el mes.'))
    router.refresh()
  }

  const boton =
    'inline-flex items-center gap-2 rounded-control px-4 py-2 text-sm font-medium transition-colors disabled:opacity-60 ' +
    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]'

  if (!declarado) {
    return (
      <div className="rounded-card border border-border bg-surface p-5 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted max-w-xl">
            ¿Ya presentaste el F29 de {mesNombre} en el SII? Márcalo como declarado para guardar los valores de respaldo y
            apagar los avisos de vencimiento de este mes.
          </p>
          <button onClick={marcar} disabled={cargando} className={`${boton} bg-brand text-white hover:bg-brand-hover`}>
            {cargando && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
            Marcar F29 como declarado
          </button>
        </div>
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
      </div>
    )
  }

  const diferencias = CAMPOS.filter((c) => Number(declarado[c.clave] ?? 0) !== Number(actual[c.clave] ?? 0))

  return (
    <div className="space-y-3">
      <div className="rounded-card border border-success/25 bg-success/[0.08] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2 text-sm text-success">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              F29 de {mesNombre} {anio} marcado como declarado el{' '}
              {new Date(declarado.declarado_at).toLocaleDateString('es-CL')}.
            </span>
          </div>
          <button
            onClick={reabrir}
            disabled={cargando}
            className={`${boton} border border-border bg-surface text-ink hover:bg-background print:hidden`}
          >
            {cargando && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
            Reabrir mes
          </button>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
          {CAMPOS.map((c) => (
            <div key={c.clave} className="flex justify-between gap-3">
              <dt className="text-muted">{c.etiqueta} declarado</dt>
              <dd className="tabular-nums text-ink">{formatCLP(Number(declarado[c.clave] ?? 0))}</dd>
            </div>
          ))}
        </dl>
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
      </div>

      {diferencias.length > 0 && (
        <div className="flex items-start gap-2 rounded-card border border-warning/25 bg-warning/[0.08] p-4 text-sm text-warning">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Los datos de este mes cambiaron después de declarar. Diferencias con lo declarado:{' '}
            {diferencias
              .map(
                (c) =>
                  `${c.etiqueta.toLowerCase()} ${formatCLP(Number(actual[c.clave] ?? 0))} (declarado ${formatCLP(Number(declarado[c.clave] ?? 0))})`
              )
              .join('; ')}
            . Si ya presentaste el F29, revisa con tu contador si corresponde una declaración rectificatoria.
          </span>
        </div>
      )}
    </div>
  )
}
