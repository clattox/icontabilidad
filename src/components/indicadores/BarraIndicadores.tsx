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

/** Valores de referencia (solo informativos). Se ven al día cuando la fuente responde; si no, el último guardado con su fecha. */
export default function BarraIndicadores({ indicadores }: { indicadores: Indicadores }) {
  const hay = ITEMS.some((i) => indicadores[i.codigo])
  if (!hay) return null
  return (
    <div className="print:hidden mb-6 rounded-card border border-border bg-surface px-4 py-2.5">
      <p className="sr-only">Indicadores económicos de referencia</p>
      <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {ITEMS.map(({ codigo, nombre, decimales }) => {
          const v = indicadores[codigo]
          if (!v) return null
          return (
            <div key={codigo} className="flex items-baseline gap-1.5">
              <dt className="text-muted">{nombre}</dt>
              <dd className="font-medium text-ink tabular-nums">
                ${formato(v.valor, decimales)}
                <span className="ml-1 font-normal text-muted">({fechaCorta(v.fecha)})</span>
              </dd>
            </div>
          )
        })}
      </dl>
      {indicadores.error && (
        <p className="mt-1 text-sm text-muted">Algunos valores son los últimos guardados: no se pudo actualizar ahora.</p>
      )}
    </div>
  )
}
