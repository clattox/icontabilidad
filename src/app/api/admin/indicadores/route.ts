import { NextResponse } from 'next/server'
import { requireSuperusuarioApi } from '@/lib/admin-auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { obtenerIndicadores, CODIGOS } from '@/lib/indicadores'

/**
 * accion 'refrescar': vuelve a consultar mindicador.cl ahora mismo.
 * accion 'manual': guarda un valor de UF/UTM/dólar/euro escrito a mano (no lo pisa la sincronización).
 */
export async function POST(request: Request) {
  const auth = await requireSuperusuarioApi()
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => ({}))

  if (body.accion === 'refrescar') {
    const ind = await obtenerIndicadores({ forzar: true })
    if (ind.error) return NextResponse.json({ error: ind.error }, { status: 502 })
    return NextResponse.json({ ok: true })
  }

  if (body.accion === 'manual') {
    const { codigo, fecha, valor } = body
    if (!(CODIGOS as readonly string[]).includes(codigo)) {
      return NextResponse.json({ error: 'Indicador inválido' }, { status: 400 })
    }
    if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(fecha))) {
      return NextResponse.json({ error: 'Fecha inválida' }, { status: 400 })
    }
    const n = typeof valor === 'number' ? valor : Number(valor)
    if (!Number.isFinite(n) || n <= 0 || n > 10_000_000) {
      return NextResponse.json({ error: 'Valor inválido' }, { status: 400 })
    }
    const admin = createAdminClient()
    const { error } = await admin
      .from('indicadores')
      .upsert(
        { codigo, fecha, valor: n, manual: true, fuente: 'Manual', updated_at: new Date().toISOString() },
        { onConflict: 'codigo,fecha' }
      )
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: 'Acción inválida' }, { status: 400 })
}
