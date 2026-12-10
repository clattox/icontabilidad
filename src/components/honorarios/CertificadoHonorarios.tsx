'use client'

import { useMemo, useState } from 'react'
import { AlertTriangle, Printer } from 'lucide-react'
import { formatCLP } from '@/lib/utils'
import type { DocumentoCV, Empresa, Periodo } from '@/types'

interface DocumentoConAnio extends DocumentoCV {
  anio: number
}

export default function CertificadoHonorarios({
  empresa,
  documentos,
  periodos,
}: {
  empresa: Empresa
  documentos: DocumentoConAnio[]
  periodos: Periodo[]
}) {
  const aniosDisponibles = useMemo(
    () => Array.from(new Set(documentos.map((d) => d.anio))).sort((a, b) => b - a),
    [documentos]
  )
  const [anio, setAnio] = useState<number>(aniosDisponibles[0] ?? new Date().getFullYear())
  const [rut, setRut] = useState<string>('')
  const [tasaRetencion, setTasaRetencion] = useState<string>('14.5')

  const docsDelAnio = useMemo(() => documentos.filter((d) => d.anio === anio), [documentos, anio])

  const personas = useMemo(() => {
    const mapa = new Map<string, { rut: string; nombre: string; total: number }>()
    for (const d of docsDelAnio) {
      if (!d.rut_contraparte) continue
      const actual = mapa.get(d.rut_contraparte) ?? {
        rut: d.rut_contraparte,
        nombre: d.razon_social_contraparte ?? '',
        total: 0,
      }
      actual.total += d.exento || 0
      if (!actual.nombre && d.razon_social_contraparte) actual.nombre = d.razon_social_contraparte
      mapa.set(d.rut_contraparte, actual)
    }
    return Array.from(mapa.values()).sort((a, b) => a.nombre.localeCompare(b.nombre))
  }, [docsDelAnio])

  const docsPersona = useMemo(
    () => docsDelAnio.filter((d) => d.rut_contraparte === rut).sort((a, b) => a.fecha.localeCompare(b.fecha)),
    [docsDelAnio, rut]
  )
  const persona = personas.find((p) => p.rut === rut)
  const montoBruto = docsPersona.reduce((acc, d) => acc + (d.exento || 0), 0)
  const porcentaje = Number(tasaRetencion) || 0
  const retencion = Math.round((montoBruto * porcentaje) / 100)
  const liquido = montoBruto - retencion

  if (periodos.length === 0 || documentos.length === 0) {
    return (
      <div className="bg-surface rounded-card border border-border text-center py-16">
        <p className="text-muted text-sm">
          Aún no hay documentos tipo &quot;Boleta de honorarios&quot; registrados como compra en el
          Libro de Compras y Ventas. Regístralos allí con ese tipo de documento y aparecerán aquí.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2 rounded-card border border-warning/25 bg-warning/[0.08] p-4 text-sm text-warning print:hidden">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Este certificado se genera a partir de los documentos tipo &quot;Boleta de honorarios&quot; registrados
          como compra en el Libro de Compras y Ventas. La tasa de retención es editable — verifica el
          porcentaje vigente en sii.cl antes de emitir el certificado, ya que cambia cada año.
        </span>
      </div>

      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <div>
          <label className="mb-1 block text-xs font-medium text-muted">Año</label>
          <select
            value={anio}
            onChange={(e) => {
              setAnio(Number(e.target.value))
              setRut('')
            }}
            className="rounded-control border border-border bg-surface text-ink px-3 py-1.5 text-sm
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          >
            {aniosDisponibles.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
        <div className="flex-1 min-w-[220px]">
          <label className="mb-1 block text-xs font-medium text-muted">Persona / RUT</label>
          <select
            value={rut}
            onChange={(e) => setRut(e.target.value)}
            className="w-full rounded-control border border-border bg-surface text-ink px-3 py-1.5 text-sm
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          >
            <option value="">Selecciona una persona...</option>
            {personas.map((p) => (
              <option key={p.rut} value={p.rut}>
                {p.rut} {p.nombre && `· ${p.nombre}`} ({formatCLP(p.total)})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted">Tasa de retención (%)</label>
          <input
            type="number"
            step="0.1"
            value={tasaRetencion}
            onChange={(e) => setTasaRetencion(e.target.value)}
            className="w-28 rounded-control border border-border bg-surface text-ink px-3 py-1.5 text-sm
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          />
        </div>
        {rut && (
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-control bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          >
            <Printer className="h-4 w-4" />
            Imprimir / PDF
          </button>
        )}
      </div>

      {!rut ? (
        <div className="bg-surface rounded-card border border-border text-center py-16">
          <p className="text-muted text-sm">Selecciona una persona para generar su certificado</p>
        </div>
      ) : (
        <div className="bg-surface rounded-card border border-border p-8 text-sm">
          <div className="text-center mb-6">
            <p className="font-semibold text-ink text-base">
              CERTIFICADO DE HONORARIOS PAGADOS
            </p>
            <p className="text-muted">Año tributario {anio}</p>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-1 mb-6 text-ink">
            <p><span className="text-muted">Empresa pagadora:</span> {empresa.razon_social}</p>
            <p><span className="text-muted">RUT empresa:</span> {empresa.rut}</p>
            <p><span className="text-muted">Beneficiario:</span> {persona?.nombre || '—'}</p>
            <p><span className="text-muted">RUT beneficiario:</span> {rut}</p>
          </div>

          <p className="text-ink mb-4">
            Se certifica que durante el año {anio} se pagaron los siguientes honorarios por servicios
            prestados, según boletas de honorarios electrónicas registradas:
          </p>

          <table className="w-full text-sm mb-6">
            <thead>
              <tr className="text-left text-muted text-xs border-b border-border">
                <th className="py-2">Fecha</th>
                <th className="py-2">Folio</th>
                <th className="py-2 text-right">Monto bruto</th>
              </tr>
            </thead>
            <tbody>
              {docsPersona.map((d) => (
                <tr key={d.id} className="border-b border-border">
                  <td className="py-2 text-ink">{d.fecha}</td>
                  <td className="py-2 text-ink">{d.folio || '—'}</td>
                  <td className="py-2 text-right text-ink tabular-nums">{formatCLP(d.exento)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="ml-auto max-w-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-muted">Total honorarios brutos</span>
              <span className="font-medium text-ink tabular-nums">{formatCLP(montoBruto)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Retención ({porcentaje}%)</span>
              <span className="font-medium text-ink tabular-nums">{formatCLP(retencion)}</span>
            </div>
            <div className="flex justify-between border-t border-border pt-1.5">
              <span className="font-semibold text-ink">Total líquido pagado</span>
              <span className="font-semibold text-ink tabular-nums">{formatCLP(liquido)}</span>
            </div>
          </div>

          <p className="mt-8 text-xs text-muted">
            Certificado generado por iContabilidad a partir de los registros contables de la empresa.
            Verifica los montos y la tasa de retención vigente en sii.cl antes de utilizar este
            documento como respaldo tributario definitivo.
          </p>
        </div>
      )}
    </div>
  )
}
