import { NextResponse } from 'next/server'
import { requireSuperusuarioApi } from '@/lib/admin-auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { validarParametro } from '@/lib/parametros'

/** Cambia un parámetro tributario y deja registro del cambio (valor anterior, nuevo, motivo, quién). */
export async function POST(request: Request) {
  const auth = await requireSuperusuarioApi()
  if (!auth.ok) return auth.response

  const { codigo, valor, vigente_desde, nota } = await request.json().catch(() => ({}))
  const v = validarParametro(codigo, valor)
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 })

  const motivo = typeof nota === 'string' ? nota.trim() : ''
  if (motivo.length < 3 || motivo.length > 300) {
    return NextResponse.json({ error: 'Indica el motivo del cambio (entre 3 y 300 caracteres)' }, { status: 400 })
  }
  let vigencia: string | null = null
  if (vigente_desde != null && vigente_desde !== '') {
    if (typeof vigente_desde !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(vigente_desde)) {
      return NextResponse.json({ error: 'Fecha de vigencia inválida' }, { status: 400 })
    }
    vigencia = vigente_desde
  }

  const admin = createAdminClient()
  const { data: actual } = await admin
    .from('parametros_tributarios')
    .select('valor')
    .eq('codigo', codigo)
    .maybeSingle()

  const { error: errLog } = await admin.from('parametros_log').insert({
    codigo,
    valor_anterior: actual ? Number(actual.valor) : null,
    valor_nuevo: v.valor,
    vigente_desde: vigencia,
    nota: motivo,
    cambiado_por: auth.user.id,
  })
  if (errLog) return NextResponse.json({ error: errLog.message }, { status: 500 })

  const { error } = await admin.from('parametros_tributarios').upsert(
    {
      codigo,
      valor: v.valor,
      vigente_desde: vigencia,
      nota: motivo,
      updated_at: new Date().toISOString(),
      updated_by: auth.user.id,
    },
    { onConflict: 'codigo' }
  )
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
