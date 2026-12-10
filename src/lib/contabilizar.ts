import type { SupabaseClient } from '@supabase/supabase-js'
import { TIPOS_DOC } from '@/lib/iva'
import type { DocumentoCV, FormaPago, PlanCuenta } from '@/types'

/** Cuentas de balance que usa el asiento automático. Se reutilizan si ya existen (por nombre) o se crean. */
const CUENTAS_AUTO = {
  caja: { nombres: ['caja'], codigo: '110', nombre: 'Caja', tipo: 'activo' },
  banco: { nombres: ['banco', 'banco cuenta corriente'], codigo: '111', nombre: 'Banco', tipo: 'activo' },
  clientes: { nombres: ['clientes', 'deudores por venta'], codigo: '112', nombre: 'Clientes', tipo: 'activo' },
  ivaCF: { nombres: ['iva credito fiscal', 'iva cf'], codigo: '113', nombre: 'IVA Crédito Fiscal', tipo: 'activo' },
  proveedores: { nombres: ['proveedores'], codigo: '301', nombre: 'Proveedores', tipo: 'pasivo' },
  ivaDF: { nombres: ['iva debito fiscal', 'iva df'], codigo: '302', nombre: 'IVA Débito Fiscal', tipo: 'pasivo' },
  retencionHonorarios: {
    nombres: ['retencion honorarios por pagar', 'retenciones de honorarios', 'retencion de honorarios'],
    codigo: '304',
    nombre: 'Retención Honorarios por Pagar',
    tipo: 'pasivo',
  },
  capital: {
    nombres: ['capital y saldo inicial', 'capital'],
    codigo: '303',
    nombre: 'Capital y Saldo Inicial',
    tipo: 'pasivo',
  },
} as const

type ClaveCuenta = keyof typeof CUENTAS_AUTO

const norm = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Devuelve los ids de las cuentas automáticas, creando las que falten en el plan de la empresa. */
async function asegurarCuentas(
  supabase: SupabaseClient,
  empresaId: string,
  claves: ClaveCuenta[] = ['caja', 'banco', 'clientes', 'ivaCF', 'proveedores', 'ivaDF']
): Promise<Record<ClaveCuenta, string>> {
  const { data, error } = await supabase.from('plan_cuentas').select('*').eq('empresa_id', empresaId)
  if (error) throw error
  const existentes = (data as PlanCuenta[]) ?? []
  const codigosUsados = new Set(existentes.map((c) => c.codigo))
  const ids = {} as Record<ClaveCuenta, string>

  for (const clave of claves) {
    const spec = CUENTAS_AUTO[clave]
    const encontrada = existentes.find(
      (c) => c.tipo === spec.tipo && (spec.nombres as readonly string[]).includes(norm(c.nombre))
    )
    if (encontrada) {
      ids[clave] = encontrada.id
      continue
    }
    let codigo: string = spec.codigo
    while (codigosUsados.has(codigo)) codigo = String(Number(codigo) + 10)
    const { data: nueva, error: err } = await supabase
      .from('plan_cuentas')
      .insert({ empresa_id: empresaId, codigo, nombre: spec.nombre, tipo: spec.tipo })
      .select('id')
      .single()
    if (err) throw err
    codigosUsados.add(codigo)
    ids[clave] = (nueva as { id: string }).id
  }
  return ids
}

function contrapartida(tipo: 'compra' | 'venta', pago: FormaPago, c: Record<ClaveCuenta, string>): string {
  if (pago === 'efectivo') return c.caja
  if (pago === 'transferencia' || pago === 'tarjeta') return c.banco
  return tipo === 'compra' ? c.proveedores : c.clientes
}

type Fila = {
  periodo_id: string
  empresa_id: string
  fecha: string
  mes: number
  n_comprobante: string | null
  detalle: string
  cuenta_id: string
  debe: number
  haber: number
  asiento_id: string
  documento_cv_id: string
}

/** Construye las filas del asiento de un documento (doble entrada, siempre cuadrado). */
function asientoDeDocumento(doc: DocumentoCV, c: Record<ClaveCuenta, string>): Fila[] {
  if (!doc.cuenta_id || !doc.forma_pago || !doc.total) return []
  const esCompra = doc.tipo === 'compra'
  // Una nota de crédito invierte el asiento del documento original.
  const invierte = doc.tipo_doc === 'nota_credito'
  const total = Math.abs(doc.total)
  const iva = Math.min(Math.abs(doc.iva || 0), total)
  // Boleta de honorarios: el gasto es el monto bruto; `total` es el líquido y la retención queda por pagar.
  const retencion = doc.tipo_doc === 'boleta_honorarios' ? Math.max(0, doc.retencion || 0) : 0
  const base = total - iva + retencion // neto + exento: el resto siempre cuadra con el total

  const etiqueta = TIPOS_DOC.find((t) => t.value === doc.tipo_doc)?.label ?? doc.tipo_doc
  const detalle = `${etiqueta}${doc.folio ? ` ${doc.folio}` : ''}${
    doc.razon_social_contraparte ? ` — ${doc.razon_social_contraparte}` : ''
  }`
  const asientoId = crypto.randomUUID()
  const comun = {
    periodo_id: doc.periodo_id,
    empresa_id: doc.empresa_id,
    fecha: doc.fecha,
    mes: doc.mes,
    n_comprobante: doc.folio,
    detalle,
    asiento_id: asientoId,
    documento_cv_id: doc.id,
  }

  // En una compra la cuenta elegida y el IVA van al Debe y la contrapartida al Haber; en una venta, al revés.
  const lineasDebe = esCompra !== invierte
  const mk = (cuenta_id: string, monto: number, alDebe: boolean): Fila => ({
    ...comun,
    cuenta_id,
    debe: alDebe ? monto : 0,
    haber: alDebe ? 0 : monto,
  })

  const filas: Fila[] = []
  if (base > 0) filas.push(mk(doc.cuenta_id, base, lineasDebe))
  if (iva > 0) filas.push(mk(esCompra ? c.ivaCF : c.ivaDF, iva, lineasDebe))
  if (retencion > 0) filas.push(mk(c.retencionHonorarios, retencion, !lineasDebe))
  filas.push(mk(contrapartida(doc.tipo, doc.forma_pago, c), total, !lineasDebe))
  return filas
}

/**
 * Genera (o regenera) los asientos de los documentos dados.
 * Borra primero cualquier asiento previo de esos documentos, así se puede llamar tras editar.
 */
export async function contabilizarDocumentos(supabase: SupabaseClient, docs: DocumentoCV[]): Promise<number> {
  const listos = docs.filter((d) => d.cuenta_id && d.forma_pago && d.total)
  if (listos.length === 0) return 0
  const empresaId = listos[0].empresa_id
  const claves: ClaveCuenta[] = ['caja', 'banco', 'clientes', 'ivaCF', 'proveedores', 'ivaDF']
  if (listos.some((d) => d.tipo_doc === 'boleta_honorarios' && (d.retencion || 0) > 0)) claves.push('retencionHonorarios')
  const cuentas = await asegurarCuentas(supabase, empresaId, claves)

  const ids = listos.map((d) => d.id)
  for (let i = 0; i < ids.length; i += 200) {
    const { error } = await supabase
      .from('movimientos')
      .delete()
      .in('documento_cv_id', ids.slice(i, i + 200))
    if (error) throw error
  }

  const filas = listos.flatMap((d) => asientoDeDocumento(d, cuentas))
  for (let i = 0; i < filas.length; i += 500) {
    const { error } = await supabase.from('movimientos').insert(filas.slice(i, i + 500))
    if (error) throw error
  }
  return listos.length
}

/** Contabiliza los documentos del período que tienen cuenta y forma de pago pero aún no tienen asiento. */
export async function contabilizarPendientes(
  supabase: SupabaseClient,
  periodoId: string,
  docs: DocumentoCV[]
): Promise<number> {
  const { data, error } = await supabase
    .from('movimientos')
    .select('documento_cv_id')
    .eq('periodo_id', periodoId)
    .not('documento_cv_id', 'is', null)
  if (error) throw error
  const con = new Set((data as { documento_cv_id: string }[]).map((m) => m.documento_cv_id))
  return contabilizarDocumentos(
    supabase,
    docs.filter((d) => !con.has(d.id))
  )
}

/**
 * Registra (o reemplaza) el saldo inicial de Caja y Banco como un asiento de apertura:
 * Debe Caja y/o Banco, Haber "Capital y Saldo Inicial". Fecha: 1 de enero del período.
 */
export async function guardarSaldoInicial(
  supabase: SupabaseClient,
  datos: { empresaId: string; periodoId: string; anio: number; caja: number; banco: number }
): Promise<void> {
  const { empresaId, periodoId, anio, caja, banco } = datos
  const { error: errDel } = await supabase
    .from('movimientos')
    .delete()
    .eq('periodo_id', periodoId)
    .eq('detalle', DETALLE_SALDO_INICIAL)
  if (errDel) throw errDel
  if (caja <= 0 && banco <= 0) return

  const c = await asegurarCuentas(supabase, empresaId, ['caja', 'banco', 'capital'])
  const asientoId = crypto.randomUUID()
  const comun = {
    periodo_id: periodoId,
    empresa_id: empresaId,
    fecha: `${anio}-01-01`,
    mes: 1,
    n_comprobante: null,
    detalle: DETALLE_SALDO_INICIAL,
    asiento_id: asientoId,
  }
  const filas = []
  if (caja > 0) filas.push({ ...comun, cuenta_id: c.caja, debe: caja, haber: 0 })
  if (banco > 0) filas.push({ ...comun, cuenta_id: c.banco, debe: banco, haber: 0 })
  filas.push({ ...comun, cuenta_id: c.capital, debe: 0, haber: caja + banco })
  const { error } = await supabase.from('movimientos').insert(filas)
  if (error) throw error
}

export const DETALLE_SALDO_INICIAL = 'Saldo inicial'

/**
 * Registra el pago de un documento a crédito y genera su asiento:
 * compra: Debe Proveedores / Haber Caja o Banco; venta: Debe Caja o Banco / Haber Clientes.
 * Si falla el asiento, deshace el pago para no dejar datos a medias.
 */
export async function registrarPagoDocumento(
  supabase: SupabaseClient,
  doc: DocumentoCV,
  pago: { fecha: string; monto: number; medio: 'efectivo' | 'transferencia' | 'tarjeta' }
): Promise<void> {
  const { data: creado, error } = await supabase
    .from('pagos_cv')
    .insert({ empresa_id: doc.empresa_id, documento_id: doc.id, ...pago })
    .select('id')
    .single()
  if (error) throw error
  const pagoId = (creado as { id: string }).id

  try {
    const c = await asegurarCuentas(supabase, doc.empresa_id, ['caja', 'banco', 'clientes', 'proveedores'])
    const dinero = pago.medio === 'efectivo' ? c.caja : c.banco
    const etiqueta = TIPOS_DOC.find((t) => t.value === doc.tipo_doc)?.label ?? doc.tipo_doc
    const detalle = `Pago ${etiqueta}${doc.folio ? ` ${doc.folio}` : ''}${
      doc.razon_social_contraparte ? ` — ${doc.razon_social_contraparte}` : ''
    }`
    const asientoId = crypto.randomUUID()
    const comun = {
      periodo_id: doc.periodo_id,
      empresa_id: doc.empresa_id,
      fecha: pago.fecha,
      mes: Number(pago.fecha.split('-')[1]),
      n_comprobante: doc.folio,
      detalle,
      asiento_id: asientoId,
      pago_cv_id: pagoId,
    }
    const esCompra = doc.tipo === 'compra'
    const { error: errMov } = await supabase.from('movimientos').insert([
      { ...comun, cuenta_id: esCompra ? c.proveedores : dinero, debe: pago.monto, haber: 0 },
      { ...comun, cuenta_id: esCompra ? dinero : c.clientes, debe: 0, haber: pago.monto },
    ])
    if (errMov) throw errMov
  } catch (e) {
    await supabase.from('pagos_cv').delete().eq('id', pagoId)
    throw e
  }
}
