import Link from 'next/link'
import type { Indicadores } from '@/lib/indicadores'

function fechaCorta(iso: string): string {
  const [, m, d] = iso.split('-')
  return `${d}-${m}`
}

function formato(n: number, decimales: number): string {
  return new Intl.NumberFormat('es-CL', { minimumFractionDigits: decimales, maximumFractionDigits: decimales }).format(n)
}

const ITEMS = [
  { codigo: 'uf', nombre: 'UF', decimales: 2 },
  { codigo: 'utm', nombre: 'UTM', decimales: 0 },
  { codigo: 'dolar', nombre: 'Dólar', decimales: 2 },
  { codigo: 'euro', nombre: 'Euro', decimales: 2 },
] as const

/**
 * Franja fina con valores de referencia (solo informativos): UF, UTM, dólar, euro, IVA e ingreso mínimo vigentes.
 * Si la fuente no responde, muestra el último valor guardado con su fecha.
 * Centrada; en pantallas angostas se desliza de lado (con teclado: Tab y flechas).
 */
export default function BarraIndicadores({
  indicadores,
  ivaTasa,
  ingresoMinimo,
}: {
  indicadores: Indicadores
  /** Fracción, p. ej. 0.19 */
  ivaTasa?: number
  /** Pesos; valor ingresado a mano (parámetro), no viene de la API. */
  ingresoMinimo?: number
}) {
  const hay = ITEMS.some((i) => indicadores[i.codigo]) || ivaTasa != null || ingresoMinimo != null
  if (!hay) return null
  return (
    <div className="border-b border-border bg-surface print:hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div
          role="region"
          aria-label="Indicadores económicos de referencia"
          tabIndex={0}
          className="flex gap-x-6 overflow-x-auto py-2 text-sm whitespace-nowrap [&>:first-child]:ml-auto [&>:last-child]:mr-auto
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--color-focus)]"
        >
          {ITEMS.map(({ codigo, nombre, decimales }) => {
            const v = indicadores[codigo]
            if (!v) return null
            const dif = v.anterior ? Math.round((v.valor - v.anterior.valor) * 100) / 100 : null
            return (
              <span key={codigo} className="flex items-baseline gap-1.5">
                <span className="text-muted">{nombre}</span>
                <span className="font-medium text-ink tabular-nums">
                  ${formato(v.valor, decimales)}
                  <span className="ml-1 font-normal text-muted">({fechaCorta(v.fecha)})</span>
                </span>
                {dif != null && v.anterior && (
                  <span
                    className={`tabular-nums text-xs ${dif > 0 ? 'text-success' : dif < 0 ? 'text-danger' : 'text-muted'}`}
                    title={`${dif > 0 ? 'Subió' : dif < 0 ? 'Bajó' : 'Sin cambio'} ${
                      dif === 0 ? '' : `$${formato(Math.abs(dif), decimales)} `
                    }respecto al ${fechaCorta(v.anterior.fecha)}`}
                  >
                    <span aria-hidden="true">{dif > 0 ? '▲' : dif < 0 ? '▼' : '–'}</span>
                    <span className="sr-only">
                      {dif > 0 ? 'Sube' : dif < 0 ? 'Baja' : 'Sin cambio'} respecto al {fechaCorta(v.anterior.fecha)}
                    </span>
                  </span>
                )}
              </span>
            )
          })}
          {ivaTasa != null && (
            <span className="flex items-baseline gap-1.5">
              <span className="text-muted">IVA</span>
              <span className="font-medium text-ink tabular-nums">
                {new Intl.NumberFormat('es-CL', { maximumFractionDigits: 2 }).format(ivaTasa * 100)}%
              </span>
            </span>
          )}
          {ingresoMinimo != null && (
            <span className="flex items-baseline gap-1.5" title="Ingreso mínimo mensual (18 a 65 años). Valor ingresado a mano según la Dirección del Trabajo.">
              <span className="text-muted">Ingreso mínimo</span>
              <span className="font-medium text-ink tabular-nums">${formato(ingresoMinimo, 0)}</span>
            </span>
          )}
          <Link
            href="/dashboard/valores-vigentes"
            className="text-muted underline underline-offset-2 hover:text-ink
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          >
            Ver detalle
          </Link>
          {indicadores.error && (
            <span className="text-muted">Algunos valores son los últimos guardados: no se pudo actualizar ahora.</span>
          )}
        </div>
      </div>
    </div>
  )
}
