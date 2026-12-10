import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Restaura un respaldo (archivo de /respaldo) EN UNA EMPRESA VACÍA, en pasos:
 *  - iniciar:  comprueba que la empresa es del usuario, que no tiene datos y que el RUT del
 *              archivo coincide; quita el plan de cuentas y los períodos de relleno.
 *  - lote:     inserta un lote de filas de una tabla. Los IDs nuevos los genera el navegador
 *              (así las referencias entre tablas quedan resueltas); aquí se fuerza empresa_id.
 *  - verificar: cuenta filas por tabla y suma Debe/Haber para comparar con el archivo.
 *  - revertir: deja la empresa sin datos (se usa si algo falla a mitad de camino).
 * Las inserciones usan el cliente del usuario: RLS aplica (incluido el bloqueo por prueba vencida).
 */
const TABLAS_ORDEN = [
  'periodos',
  'plan_cuentas',
  'empleados',
  'documentos_cv',
  'pagos_cv',
  'movimientos',
  'f29_declarados',
  'liquidaciones',
  'asistencias',
] as const
type Tabla = (typeof TABLAS_ORDEN)[number]

// Orden de borrado: primero lo que referencia a otras tablas.
const BORRADO_ORDEN = [...TABLAS_ORDEN].reverse()
const TABLAS_CON_DATOS = ['documentos_cv', 'movimientos', 'pagos_cv', 'f29_declarados', 'empleados', 'liquidaciones', 'asistencias'] as const
const MAX_FILAS_POR_LOTE = 1000
// Columnas que nunca se aceptan del archivo.
const COLUMNAS_PROHIBIDAS = ['empresa_id', 'contador_id']

const normalizarRut = (r: unknown) => String(r ?? '').replace(/[^0-9kK]/g, '').toLowerCase()

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 })
  }

  const { data: empresa } = await supabase.from('empresas').select('id, rut, contador_id').eq('id', id).single()
  if (!empresa || empresa.contador_id !== user.id) {
    return NextResponse.json({ error: 'No se encontró la empresa' }, { status: 404 })
  }

  const admin = createAdminClient()

  if (body.accion === 'iniciar') {
    if (normalizarRut(body.rut) !== normalizarRut(empresa.rut)) {
      return NextResponse.json({ error: 'El RUT del respaldo no coincide con el de esta empresa.' }, { status: 400 })
    }
    for (const tabla of TABLAS_CON_DATOS) {
      const { count, error } = await supabase.from(tabla).select('id', { count: 'exact', head: true }).eq('empresa_id', id)
      if (error) return NextResponse.json({ error: `No se pudo revisar "${tabla}": ${error.message}` }, { status: 500 })
      if ((count ?? 0) > 0) {
        return NextResponse.json(
          { error: 'La empresa ya tiene datos. Solo se puede restaurar en una empresa vacía: usa primero "Borrar todos los datos".' },
          { status: 409 }
        )
      }
    }
    for (const tabla of ['plan_cuentas', 'periodos'] as const) {
      const { error } = await admin.from(tabla).delete().eq('empresa_id', id)
      if (error) return NextResponse.json({ error: `No se pudo preparar "${tabla}": ${error.message}` }, { status: 500 })
    }
    return NextResponse.json({ ok: true })
  }

  if (body.accion === 'lote') {
    const tabla = body.tabla as Tabla
    const filas = body.filas
    if (!TABLAS_ORDEN.includes(tabla) || !Array.isArray(filas) || filas.length === 0 || filas.length > MAX_FILAS_POR_LOTE) {
      return NextResponse.json({ error: 'Lote inválido' }, { status: 400 })
    }
    const limpias = filas.map((f) => {
      if (!f || typeof f !== 'object' || Array.isArray(f)) return null
      const fila: Record<string, unknown> = { ...(f as Record<string, unknown>) }
      for (const c of COLUMNAS_PROHIBIDAS) delete fila[c]
      fila.empresa_id = id
      return fila
    })
    if (limpias.some((f) => f === null)) return NextResponse.json({ error: 'Lote inválido' }, { status: 400 })
    const { error } = await supabase.from(tabla).insert(limpias as Record<string, unknown>[])
    if (error) return NextResponse.json({ error: `No se pudo cargar "${tabla}": ${error.message}` }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  if (body.accion === 'verificar') {
    const conteos: Record<string, number> = {}
    for (const tabla of TABLAS_ORDEN) {
      const { count } = await supabase.from(tabla).select('id', { count: 'exact', head: true }).eq('empresa_id', id)
      conteos[tabla] = count ?? 0
    }
    let debe = 0
    let haber = 0
    for (let desde = 0; ; desde += 1000) {
      const { data } = await supabase
        .from('movimientos')
        .select('debe, haber')
        .eq('empresa_id', id)
        .order('id', { ascending: true })
        .range(desde, desde + 999)
      for (const m of data ?? []) {
        debe += Number(m.debe) || 0
        haber += Number(m.haber) || 0
      }
      if (!data || data.length < 1000) break
    }
    return NextResponse.json({ ok: true, conteos, debe, haber })
  }

  if (body.accion === 'revertir') {
    for (const tabla of BORRADO_ORDEN) {
      const { error } = await admin.from(tabla).delete().eq('empresa_id', id)
      if (error) return NextResponse.json({ error: `No se pudo deshacer "${tabla}": ${error.message}` }, { status: 500 })
    }
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: 'Acción desconocida' }, { status: 400 })
}
