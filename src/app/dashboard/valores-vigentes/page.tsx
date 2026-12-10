import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { DEFINICIONES, type FilaParametro } from '@/lib/parametros'
import { obtenerIndicadores, type CodigoIndicador } from '@/lib/indicadores'

function fmtFecha(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}-${m}-${y}`
}

function fmtNum(n: number, decimales = 2): string {
  return new Intl.NumberFormat('es-CL', { maximumFractionDigits: decimales }).format(n)
}

const INDICADORES: { codigo: CodigoIndicador; nombre: string; decimales: number; nota?: string }[] = [
  { codigo: 'uf', nombre: 'UF', decimales: 2 },
  { codigo: 'utm', nombre: 'UTM', decimales: 0 },
  { codigo: 'dolar', nombre: 'Dólar', decimales: 2, nota: 'Solo informativo' },
  { codigo: 'euro', nombre: 'Euro', decimales: 2, nota: 'Solo informativo' },
]

export default async function ValoresVigentesPage() {
  const supabase = await createClient()
  const [{ data: filas }, indicadores] = await Promise.all([
    supabase.from('parametros_tributarios').select('codigo, valor, vigente_desde, nota, updated_at'),
    obtenerIndicadores(),
  ])
  const porCodigo = new Map(((filas as FilaParametro[] | null) ?? []).map((f) => [f.codigo, f]))

  return (
    <div>
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-2 rounded-control border border-brand bg-brand px-5 py-2.5
          text-base font-semibold text-white shadow-sm hover:bg-brand-hover hover:shadow transition mb-6
          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
      >
        <ArrowLeft className="w-5 h-5" />
        Volver a Mis Empresas
      </Link>

      <h1 className="text-display font-semibold text-ink mb-1">Valores vigentes</h1>
      <p className="text-muted text-sm mb-8 max-w-2xl">
        Valores con los que iContabilidad calcula hoy. Son de referencia: antes de usarlos en un documento oficial,
        verifícalos en el SII o el Banco Central. Si notas que alguno está desactualizado, avísanos.
      </p>

      <section className="mb-8">
        <h2 className="text-lg font-semibold text-ink mb-3">Parámetros de cálculo</h2>
        <div className="bg-surface rounded-card border border-border overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Parámetros de cálculo vigentes</caption>
            <thead>
              <tr className="text-left text-muted border-b border-border">
                <th scope="col" className="px-4 py-2 font-medium">Parámetro</th>
                <th scope="col" className="px-4 py-2 font-medium text-right">Valor</th>
                <th scope="col" className="px-4 py-2 font-medium">Vigente desde</th>
                <th scope="col" className="px-4 py-2 font-medium">Última actualización</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {DEFINICIONES.map((def) => {
                const fila = porCodigo.get(def.codigo)
                const valor = fila ? Number(fila.valor) : def.respaldo
                return (
                  <tr key={def.codigo}>
                    <td className="px-4 py-3 align-top">
                      <p className="font-medium text-ink">{def.etiqueta}</p>
                      <p className="text-muted">{def.ayuda}</p>
                    </td>
                    <td className="px-4 py-3 align-top text-right text-ink tabular-nums whitespace-nowrap">
                      {fmtNum(valor)} <span className="text-muted">{def.unidad}</span>
                    </td>
                    <td className="px-4 py-3 align-top text-ink whitespace-nowrap">
                      {fila?.vigente_desde ? fmtFecha(fila.vigente_desde) : '—'}
                    </td>
                    <td className="px-4 py-3 align-top text-ink whitespace-nowrap">
                      {fila ? fmtFecha(fila.updated_at) : 'Valor de respaldo'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-muted mt-2">
          Un cambio en estos valores aplica a lo que ingreses o calcules desde ese momento; los documentos ya guardados
          no se recalculan. Las tasas de AFP, salud y cesantía son solo el valor inicial: se pueden editar en cada
          liquidación.
        </p>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-ink mb-3">UF, UTM, dólar y euro</h2>
        <div className="bg-surface rounded-card border border-border overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Indicadores económicos de referencia</caption>
            <thead>
              <tr className="text-left text-muted border-b border-border">
                <th scope="col" className="px-4 py-2 font-medium">Indicador</th>
                <th scope="col" className="px-4 py-2 font-medium text-right">Valor</th>
                <th scope="col" className="px-4 py-2 font-medium">Fecha del valor</th>
                <th scope="col" className="px-4 py-2 font-medium">Fuente</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {INDICADORES.map(({ codigo, nombre, decimales, nota }) => {
                const v = indicadores[codigo]
                return (
                  <tr key={codigo}>
                    <td className="px-4 py-3 text-ink">
                      {nombre}
                      {nota && <span className="text-muted"> · {nota}</span>}
                    </td>
                    <td className="px-4 py-3 text-right text-ink tabular-nums whitespace-nowrap">
                      {v ? `$${fmtNum(v.valor, decimales)}` : 'Sin dato'}
                    </td>
                    <td className="px-4 py-3 text-ink whitespace-nowrap">{v ? fmtFecha(v.fecha) : '—'}</td>
                    <td className="px-4 py-3 text-muted">{v ? (v.manual ? 'Ingresado a mano' : (v.fuente ?? '—')) : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {indicadores.error && (
          <p className="text-sm text-muted mt-2">
            Algunos valores son los últimos guardados: no se pudo actualizar ahora.
          </p>
        )}
      </section>
    </div>
  )
}
