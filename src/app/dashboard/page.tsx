import { createClient } from '@/lib/supabase/server'
import { cargarParametros } from '@/lib/parametros'
import { obtenerIndicadores } from '@/lib/indicadores'
import BarraIndicadores from '@/components/indicadores/BarraIndicadores'
import Link from 'next/link'
import { Building2, Plus, ChevronRight, Lock, AlertCircle, CheckCircle2 } from 'lucide-react'
import { formatCLP, MESES } from '@/lib/utils'
import { calcularF29Anual, proximoVencimientoF29 } from '@/lib/iva'
import type { Empresa, Perfil, Periodo, DocumentoCV, PagoCV } from '@/types'

const PLAN_MAX: Record<string, number> = { free: 2, basico: 10, pro: 999 }

interface Pendiente {
  texto: string
  /** 'aviso' = requiere acción; 'info' = conviene revisar */
  nivel: 'aviso' | 'info' | 'ok'
}

interface KpiEmpresa {
  pendientes?: Pendiente[]
  ivaAPagar: number | null
  ultimaActividad: string | null
  sinPeriodo: boolean
}

export default async function DashboardPage() {
  const supabase = await createClient()
  const [parametros, indicadores] = await Promise.all([cargarParametros(supabase), obtenerIndicadores()])
  const { data: { user } } = await supabase.auth.getUser()

  const [{ data: perfil }, { data: empresas }] = await Promise.all([
    supabase.from('perfiles').select('*').eq('id', user!.id).single(),
    supabase.from('empresas').select('*').eq('activa', true).order('razon_social'),
  ])

  const maxEmpresas = (perfil as Perfil)?.max_empresas ?? 2
  const puedeAgregar = (empresas?.length ?? 0) < maxEmpresas

  const anioActual = new Date().getFullYear()
  const mesActual = new Date().getMonth() + 1

  const kpisPorEmpresa = new Map<string, KpiEmpresa>()
  if (empresas && empresas.length > 0) {
    await Promise.all(
      (empresas as Empresa[]).map(async (empresa) => {
        const { data: periodos } = await supabase
          .from('periodos')
          .select('*')
          .eq('empresa_id', empresa.id)
          .order('anio', { ascending: false })

        const periodoActivo =
          (periodos as Periodo[] | null)?.find((p) => p.anio === anioActual) ??
          (periodos as Periodo[] | null)?.[0]

        if (!periodoActivo) {
          kpisPorEmpresa.set(empresa.id, { ivaAPagar: null, ultimaActividad: null, sinPeriodo: true })
          return
        }

        const [{ data: documentos }, { data: ultimoMov }, { data: ultimoDoc }] = await Promise.all([
          supabase.from('documentos_cv').select('*').eq('periodo_id', periodoActivo.id),
          supabase
            .from('movimientos')
            .select('updated_at')
            .eq('empresa_id', empresa.id)
            .order('updated_at', { ascending: false })
            .limit(1),
          supabase
            .from('documentos_cv')
            .select('updated_at')
            .eq('empresa_id', empresa.id)
            .order('updated_at', { ascending: false })
            .limit(1),
        ])

        const todosDocs = (documentos as DocumentoCV[]) ?? []
        const f29Anual = calcularF29Anual(todosDocs)
        const mesVigente = periodoActivo.anio === anioActual ? mesActual : 12
        const datoMes = f29Anual[mesVigente - 1]
        const ivaAPagar = periodoActivo.anio === anioActual && datoMes ? datoMes.ivaAPagar : null

        const fechas = [ultimoMov?.[0]?.updated_at, ultimoDoc?.[0]?.updated_at].filter(Boolean) as string[]
        const ultimaActividad = fechas.length > 0 ? fechas.sort().reverse()[0] : null

        // Pendientes: lo que el contador debería revisar en esta empresa
        const pendientes: Pendiente[] = []
        const sinCuenta = todosDocs.filter((d) => !d.cuenta_id || !d.forma_pago).length
        if (sinCuenta > 0) {
          pendientes.push({ texto: `${sinCuenta} documento${sinCuenta === 1 ? '' : 's'} sin cuenta o forma de pago`, nivel: 'aviso' })
        }

        const listos = todosDocs.filter((d) => d.cuenta_id && d.forma_pago && d.total)
        const conAsiento = new Set<string>()
        let consultaOk = true
        for (let i = 0; i < listos.length; i += 200) {
          const { data: movs, error: errMov } = await supabase
            .from('movimientos')
            .select('documento_cv_id')
            .in('documento_cv_id', listos.slice(i, i + 200).map((d) => d.id))
          if (errMov) {
            consultaOk = false
            break
          }
          for (const m of movs ?? []) conAsiento.add(m.documento_cv_id as string)
        }
        if (consultaOk) {
          const sinAsiento = listos.filter((d) => !conAsiento.has(d.id)).length
          if (sinAsiento > 0) {
            pendientes.push({ texto: `${sinAsiento} documento${sinAsiento === 1 ? '' : 's'} sin asiento contable`, nivel: 'aviso' })
          }
        }

        if (periodoActivo.anio === anioActual && mesActual > 1) {
          const mesAnt = mesActual - 1
          if (!todosDocs.some((d) => d.mes === mesAnt)) {
            pendientes.push({ texto: `Sin documentos de ${MESES[mesAnt - 1]}`, nivel: 'info' })
          }
        }

        const venc = proximoVencimientoF29(new Date(), parametros.diaCorte)
        let yaDeclarado = false
        const periodoVenc = (periodos as Periodo[] | null)?.find((p) => p.anio === venc.anioDeclarado)
        if (periodoVenc) {
          const { data: decl } = await supabase
            .from('f29_declarados')
            .select('mes')
            .eq('periodo_id', periodoVenc.id)
            .eq('mes', venc.mesNumero)
          yaDeclarado = (decl?.length ?? 0) > 0
        }
        if (yaDeclarado) {
          pendientes.push({ texto: `F29 de ${venc.mesDeclarado} declarado`, nivel: 'ok' })
        } else if (periodoActivo.anio === anioActual && venc.diasRestantes >= 0 && venc.diasRestantes <= 7) {
          pendientes.push({
            texto: `F29 de ${venc.mesDeclarado} ${venc.diasRestantes === 0 ? 'vence hoy' : `vence en ${venc.diasRestantes} día${venc.diasRestantes === 1 ? '' : 's'}`}`,
            nivel: 'aviso',
          })
        }

        const credito = todosDocs.filter((d) => d.forma_pago === 'credito' && d.tipo_doc !== 'nota_credito')
        if (credito.length > 0) {
          const { data: pagos, error: errPagos } = await supabase
            .from('pagos_cv')
            .select('documento_id, monto')
            .eq('empresa_id', empresa.id)
          if (!errPagos) {
            const pagado = new Map<string, number>()
            for (const p of (pagos as Pick<PagoCV, 'documento_id' | 'monto'>[]) ?? []) {
              pagado.set(p.documento_id, (pagado.get(p.documento_id) ?? 0) + p.monto)
            }
            const vencidas = credito.filter((d) => {
              const dias = Math.floor((Date.now() - new Date(d.fecha + 'T00:00:00').getTime()) / 86400000)
              return dias > 60 && d.total - (pagado.get(d.id) ?? 0) > 0
            }).length
            if (vencidas > 0) {
              pendientes.push({ texto: `${vencidas} factura${vencidas === 1 ? '' : 's'} a crédito con más de 60 días`, nivel: 'aviso' })
            }
          }
        }

        kpisPorEmpresa.set(empresa.id, { ivaAPagar, ultimaActividad, sinPeriodo: false, pendientes })
      })
    )
  }

  return (
    <div>
      <BarraIndicadores indicadores={indicadores} />

      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-display font-semibold text-ink">Mis Empresas</h1>
          <p className="text-muted text-sm mt-1">
            {empresas?.length ?? 0} de {maxEmpresas} empresas en tu plan
          </p>
        </div>

        {puedeAgregar ? (
          <Link
            href="/dashboard/empresas/nueva"
            className="flex items-center gap-2 bg-brand hover:bg-brand-hover active:bg-brand-hover
              text-white px-4 py-2.5 rounded-control text-sm font-medium transition-colors
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          >
            <Plus className="w-4 h-4" />
            Nueva Empresa
          </Link>
        ) : (
          <button
            disabled
            className="flex items-center gap-2 bg-background text-muted
              px-4 py-2.5 rounded-control text-sm font-medium
              disabled:cursor-not-allowed disabled:opacity-100"
            title="Límite de empresas alcanzado — upgrade para agregar más"
          >
            <Lock className="w-4 h-4" />
            Límite alcanzado
          </button>
        )}
      </div>

      {/* Lista de empresas */}
      {!empresas || empresas.length === 0 ? (
        <div className="text-center py-16 bg-surface rounded-card border border-border">
          <Building2 className="w-7 h-7 text-muted mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-ink mb-2">
            Aún no tienes empresas
          </h3>
          <p className="text-muted text-sm mb-6 max-w-xs mx-auto">
            Agrega la primera empresa o cliente para comenzar a registrar su contabilidad
          </p>
          <Link
            href="/dashboard/empresas/nueva"
            className="inline-flex items-center gap-2 bg-brand hover:bg-brand-hover
              text-white px-5 py-2.5 rounded-control text-sm font-medium transition-colors
              focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          >
            <Plus className="w-4 h-4" />
            Agregar empresa
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {empresas.map((empresa: Empresa) => {
            const kpi = kpisPorEmpresa.get(empresa.id)
            return (
              <Link
                key={empresa.id}
                href={`/dashboard/empresa/${empresa.id}`}
                className="flex items-center justify-between gap-4 px-5 py-4 bg-surface rounded-card border border-border
                  shadow-sm hover:shadow-md hover:border-brand/40 active:bg-border/30 transition group
                  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{empresa.razon_social}</p>
                  <p className="text-sm text-muted">
                    RUT {empresa.rut}
                    {empresa.giro && ` · ${empresa.giro}`}
                  </p>
                  {kpi && !kpi.sinPeriodo && (
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {kpi.pendientes && kpi.pendientes.length > 0 ? (
                        kpi.pendientes.map((p) => (
                          <li
                            key={p.texto}
                            className={`inline-flex items-center gap-1 rounded-pill border px-2 py-0.5 text-xs ${
                              p.nivel === 'aviso'
                                ? 'border-warning/30 bg-warning/[0.08] text-warning'
                                : p.nivel === 'ok'
                                  ? 'border-success/30 bg-success/[0.08] text-success'
                                  : 'border-border bg-background text-muted'
                            }`}
                          >
                            {p.nivel === 'ok' ? <CheckCircle2 className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
                            {p.texto}
                          </li>
                        ))
                      ) : (
                        <li className="inline-flex items-center gap-1 text-xs text-success">
                          <CheckCircle2 className="h-3 w-3" />
                          Sin pendientes detectados
                        </li>
                      )}
                    </ul>
                  )}
                </div>
                <div className="flex items-center gap-6 shrink-0">
                  {kpi?.sinPeriodo ? (
                    <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-muted">
                      <AlertCircle className="w-3.5 h-3.5" />
                      Sin período creado
                    </span>
                  ) : (
                    <>
                      {kpi?.ivaAPagar != null && (
                        <div className="hidden sm:block text-right">
                          <p className="text-xs text-muted">IVA a pagar (mes actual)</p>
                          <p
                            className={`text-sm font-semibold tabular-nums ${
                              kpi.ivaAPagar > 0 ? 'text-danger' : 'text-ink'
                            }`}
                          >
                            {formatCLP(kpi.ivaAPagar)}
                          </p>
                        </div>
                      )}
                      <div className="hidden md:block text-right">
                        <p className="text-xs text-muted">Última actividad</p>
                        <p className="text-sm text-ink tabular-nums">
                          {kpi?.ultimaActividad
                            ? new Date(kpi.ultimaActividad).toLocaleDateString('es-CL')
                            : 'Sin movimientos'}
                        </p>
                      </div>
                    </>
                  )}
                  <span className="inline-flex items-center gap-1.5 rounded-control bg-brand px-3 py-1.5 text-sm font-medium text-white
                    group-hover:bg-brand-hover transition-colors">
                    Entrar
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
      )}

      {/* Banner upgrade si está al límite */}
      {!puedeAgregar && (
        <div className="mt-6 bg-background border border-border rounded-card p-5 flex items-center justify-between">
          <div>
            <p className="font-medium text-ink text-sm">
              Alcanzaste el límite de tu plan
            </p>
            <p className="text-muted text-sm mt-0.5">
              Actualiza a <strong className="text-ink">Básico</strong> o <strong className="text-ink">Pro</strong> para agregar más empresas
            </p>
          </div>
          <button className="bg-brand hover:bg-brand-hover active:bg-brand-hover text-white px-4 py-2 rounded-control text-sm font-medium transition-colors whitespace-nowrap
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]">
            Ver planes
          </button>
        </div>
      )}
    </div>
  )
}
