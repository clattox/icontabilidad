import { formatCLP, MESES } from '@/lib/utils'
import type { F29Mes } from '@/lib/iva'

/**
 * Gráfico de barras simple (SVG, sin dependencias) con el Débito Fiscal,
 * Crédito Fiscal e IVA a pagar de cada mes del año.
 */
export default function GraficoF29({ datos }: { datos: F29Mes[] }) {
  const maximo = Math.max(1, ...datos.flatMap((m) => [m.debitoFiscal, m.creditoFiscal, m.ivaAPagar]))
  const alto = 160
  const anchoBarra = 10
  const gapBarra = 2
  const gapMes = 14
  const anchoGrupo = anchoBarra * 3 + gapBarra * 2
  const paddingIzq = 8

  function h(valor: number) {
    return valor <= 0 ? 0 : Math.max(2, (valor / maximo) * alto)
  }

  return (
    <div className="bg-surface rounded-card border border-border overflow-hidden print:hidden">
      <div className="px-5 py-4 border-b border-border flex items-center justify-between">
        <h2 className="font-semibold text-ink text-sm">Débito, Crédito e IVA a pagar por mes</h2>
        <div className="flex items-center gap-3 text-xs text-muted">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-ink inline-block" /> Débito
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-brand inline-block" /> Crédito
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-danger inline-block" /> IVA a pagar
          </span>
        </div>
      </div>
      <div className="px-5 py-5 overflow-x-auto">
        <svg
          width={paddingIzq * 2 + datos.length * (anchoGrupo + gapMes)}
          height={alto + 28}
          className="min-w-full"
        >
          {datos.map((m, i) => {
            const x = paddingIzq + i * (anchoGrupo + gapMes)
            const barras = [
              { v: m.debitoFiscal, color: 'var(--color-ink)' },
              { v: m.creditoFiscal, color: 'var(--color-brand)' },
              { v: m.ivaAPagar, color: 'var(--color-danger)' },
            ]
            return (
              <g key={m.mes}>
                {barras.map((b, j) => {
                  const barH = h(b.v)
                  return (
                    <rect
                      key={j}
                      x={x + j * (anchoBarra + gapBarra)}
                      y={alto - barH}
                      width={anchoBarra}
                      height={barH}
                      fill={b.color}
                      rx={1.5}
                    >
                      <title>{`${MESES[m.mes - 1]}: ${formatCLP(b.v)}`}</title>
                    </rect>
                  )
                })}
                <text
                  x={x + anchoGrupo / 2}
                  y={alto + 16}
                  textAnchor="middle"
                  fontSize="10"
                  fill="var(--color-muted)"
                >
                  {MESES[m.mes - 1].slice(0, 3)}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}
