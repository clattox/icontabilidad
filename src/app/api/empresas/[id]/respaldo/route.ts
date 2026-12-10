import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

/**
 * Respaldo de UNA empresa: todo lo que está cargado en la app, en un archivo JSON que el
 * contador descarga. Se lee con el cliente del usuario, así que RLS garantiza que solo
 * ve lo suyo (y también funciona con la cuenta bloqueada por prueba vencida: "ver y exportar").
 * No incluye cuentas de acceso ni datos de otros contadores.
 */
const TABLAS_POR_EMPRESA = [
  'periodos',
  'plan_cuentas',
  'documentos_cv',
  'pagos_cv',
  'movimientos',
  'f29_declarados',
  'empleados',
  'liquidaciones',
  'asistencias',
] as const

const TAMANO_PAGINA = 1000

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const { data: empresa } = await supabase.from('empresas').select('*').eq('id', id).single()
  if (!empresa || empresa.contador_id !== user.id) {
    return NextResponse.json({ error: 'No se encontró la empresa' }, { status: 404 })
  }

  const datos: Record<string, unknown[]> = {}
  for (const tabla of TABLAS_POR_EMPRESA) {
    const filas: unknown[] = []
    // PostgREST entrega como máximo 1000 filas por consulta: se pide por páginas, ordenadas por id.
    for (let desde = 0; ; desde += TAMANO_PAGINA) {
      const { data, error } = await supabase
        .from(tabla)
        .select('*')
        .eq('empresa_id', id)
        .order('id', { ascending: true })
        .range(desde, desde + TAMANO_PAGINA - 1)
      if (error) {
        return NextResponse.json({ error: `No se pudo leer "${tabla}": ${error.message}` }, { status: 500 })
      }
      filas.push(...(data ?? []))
      if (!data || data.length < TAMANO_PAGINA) break
    }
    datos[tabla] = filas
  }

  const respaldo = {
    app: 'iContabilidad',
    formato: 1,
    generado: new Date().toISOString(),
    empresa,
    ...datos,
    resumen: Object.fromEntries(Object.entries(datos).map(([t, f]) => [t, f.length])),
  }

  const nombreBase = String(empresa.razon_social)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 ._-]/g, '')
    .trim()
    .replace(/\s+/g, ' ') || 'empresa'
  const fecha = new Date().toISOString().slice(0, 10)

  return new NextResponse(JSON.stringify(respaldo, null, 1), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="Respaldo ${nombreBase} ${fecha}.json"`,
      'Cache-Control': 'no-store',
    },
  })
}
