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
 * Franja fina con valores de referencia (solo informativos): UF, UTM, dólar, euro e IVA vigente.
 * Si la fuente no responde, muestra el último valor guardado con su fecha.
 * En pantallas angostas se desliza de lado (con teclado: Tab y flechas).
 */
export default function BarraIndicadores({
  indicadores,
  ivaTasa,
}: {
  indicadores: Indicadores
  /** Fracción, p. ej. 0.19 */
  ivaTasa?: number
}) {
  const hay = ITEMS.some((i) => indicadores[i.codigo]) || ivaTasa != null
  if (!hay) return null
  return (
    <div className="border-b border-border bg-surface print:hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div
          role="region"
          aria-label="Indicadores económicos de referencia"
          tabIndex={0}
          className="flex gap-x-6 overflow-x-auto py-2 text-sm whitespace-nowrap
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--color-focus)]"
        >
          {ITEMS.map(({ codigo, nombre, decimales }) => {
            const v = indicadores[codigo]
            if (!v) return null
            return (
              <span key={codigo} className="flex items-baseline gap-1.5">
                <span className="text-muted">{nombre}</span>
                <span className="font-medium text-ink tabular-nums">
                  ${formato(v.valor, decimales)}
                  <span className="ml-1 font-normal text-muted">({fechaCorta(v.fecha)})</span>
                </span>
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
          {indicadores.error && (
            <span className="text-muted">Algunos valores son los últimos guardados: no se pudo actualizar ahora.</span>
          )}
        </div>
      </div>
    </div>
  )
}
