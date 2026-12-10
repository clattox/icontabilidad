/**
 * Parámetros tributarios editables por el superusuario (tabla parametros_tributarios).
 * Si la tabla no existe todavía, falla la consulta o falta un valor, se usan los
 * valores de respaldo de DEFINICIONES (los mismos que antes estaban fijos en el código).
 */

export type CodigoParametro =
  | 'iva_tasa'
  | 'f29_dia_corte'
  | 'afp_tasa'
  | 'salud_tasa'
  | 'cesantia_tasa'
  | 'ingreso_minimo'
  | 'asigfam_tope_1'
  | 'asigfam_monto_1'
  | 'asigfam_tope_2'
  | 'asigfam_monto_2'
  | 'asigfam_tope_3'
  | 'asigfam_monto_3'

export interface DefinicionParametro {
  codigo: CodigoParametro
  etiqueta: string
  unidad: string
  ayuda: string
  respaldo: number
  min: number
  max: number
  paso: number
  entero?: boolean
}

export const DEFINICIONES: DefinicionParametro[] = [
  {
    codigo: 'iva_tasa',
    etiqueta: 'Tasa de IVA',
    unidad: '%',
    ayuda: 'Se usa al calcular el IVA de documentos nuevos en el Libro de Compras y Ventas.',
    respaldo: 19,
    min: 0.01,
    max: 50,
    paso: 0.01,
  },
  {
    codigo: 'f29_dia_corte',
    etiqueta: 'Día de vencimiento del F29',
    unidad: 'día del mes',
    ayuda: 'Referencia para los avisos de vencimiento. El plazo real puede variar: verifica el calendario del SII.',
    respaldo: 12,
    min: 1,
    max: 28,
    paso: 1,
    entero: true,
  },
  {
    codigo: 'afp_tasa',
    etiqueta: 'AFP por defecto',
    unidad: '%',
    ayuda: 'Valor inicial al crear una liquidación (10% + comisión referencial). Editable en cada liquidación.',
    respaldo: 11.44,
    min: 0,
    max: 30,
    paso: 0.01,
  },
  {
    codigo: 'salud_tasa',
    etiqueta: 'Salud por defecto',
    unidad: '%',
    ayuda: 'Valor inicial al crear una liquidación. Editable en cada liquidación.',
    respaldo: 7,
    min: 0,
    max: 20,
    paso: 0.01,
  },
  {
    codigo: 'cesantia_tasa',
    etiqueta: 'Seguro de cesantía por defecto',
    unidad: '%',
    ayuda: 'Valor inicial al crear una liquidación (trabajador, contrato indefinido). Editable en cada liquidación.',
    respaldo: 0.6,
    min: 0,
    max: 10,
    paso: 0.01,
  },
  {
    codigo: 'ingreso_minimo',
    etiqueta: 'Ingreso mínimo mensual',
    unidad: 'pesos',
    ayuda:
      'Trabajadores mayores de 18 y hasta 65 años. Lo fija la ley y ninguna API lo entrega: se ingresa a mano cuando cambie (fuente: Dirección del Trabajo, dt.gob.cl). Solo informativo en la barra.',
    respaldo: 553553,
    min: 1,
    max: 10000000,
    paso: 1,
    entero: true,
  },
  {
    codigo: 'asigfam_tope_1',
    etiqueta: 'Asignación familiar: tope tramo 1',
    unidad: 'pesos',
    ayuda: 'Ingreso mensual máximo del tramo 1 (hasta este monto). Fuente: Dirección del Trabajo / Suseso, vigente desde el 1 de mayo de 2026 (Ley N° 21.830). Aún no se usa en el cálculo de liquidaciones: es referencia.',
    respaldo: 649039,
    min: 0,
    max: 100000000,
    paso: 1,
    entero: true,
  },
  {
    codigo: 'asigfam_monto_1',
    etiqueta: 'Asignación familiar: monto por carga, tramo 1',
    unidad: 'pesos',
    ayuda: 'Monto mensual por carga en el tramo 1. Fuente: Dirección del Trabajo / Suseso, vigente desde el 1 de mayo de 2026 (Ley N° 21.830). Aún no se usa en el cálculo de liquidaciones: es referencia.',
    respaldo: 22601,
    min: 0,
    max: 10000000,
    paso: 1,
    entero: true,
  },
  {
    codigo: 'asigfam_tope_2',
    etiqueta: 'Asignación familiar: tope tramo 2',
    unidad: 'pesos',
    ayuda: 'Ingreso mensual máximo del tramo 2 (desde el tope del tramo 1 + 1). Fuente: Dirección del Trabajo / Suseso, vigente desde el 1 de mayo de 2026 (Ley N° 21.830). Aún no se usa en el cálculo de liquidaciones: es referencia.',
    respaldo: 947990,
    min: 0,
    max: 100000000,
    paso: 1,
    entero: true,
  },
  {
    codigo: 'asigfam_monto_2',
    etiqueta: 'Asignación familiar: monto por carga, tramo 2',
    unidad: 'pesos',
    ayuda: 'Monto mensual por carga en el tramo 2. Fuente: Dirección del Trabajo / Suseso, vigente desde el 1 de mayo de 2026 (Ley N° 21.830). Aún no se usa en el cálculo de liquidaciones: es referencia.',
    respaldo: 13870,
    min: 0,
    max: 10000000,
    paso: 1,
    entero: true,
  },
  {
    codigo: 'asigfam_tope_3',
    etiqueta: 'Asignación familiar: tope tramo 3',
    unidad: 'pesos',
    ayuda: 'Ingreso mensual máximo del tramo 3. Sobre este monto no hay derecho. Fuente: Dirección del Trabajo / Suseso, vigente desde el 1 de mayo de 2026 (Ley N° 21.830). Aún no se usa en el cálculo de liquidaciones: es referencia.',
    respaldo: 1478539,
    min: 0,
    max: 100000000,
    paso: 1,
    entero: true,
  },
  {
    codigo: 'asigfam_monto_3',
    etiqueta: 'Asignación familiar: monto por carga, tramo 3',
    unidad: 'pesos',
    ayuda: 'Monto mensual por carga en el tramo 3. Fuente: Dirección del Trabajo / Suseso, vigente desde el 1 de mayo de 2026 (Ley N° 21.830). Aún no se usa en el cálculo de liquidaciones: es referencia.',
    respaldo: 4382,
    min: 0,
    max: 10000000,
    paso: 1,
    entero: true,
  },
]

export interface Parametros {
  /** Fracción, p. ej. 0.19 */
  ivaTasa: number
  diaCorte: number
  afp: number
  salud: number
  cesantia: number
  /** Ingreso mínimo mensual (pesos), tramo general. Solo informativo. */
  ingresoMinimo: number
  /** Asignación familiar: [tope de ingreso, monto por carga] por tramo (informativo; aún no se usa en liquidaciones). */
  asignacionFamiliar: { tope: number; monto: number }[]
}

export const PARAMETROS_RESPALDO: Parametros = {
  ivaTasa: 0.19,
  diaCorte: 12,
  afp: 11.44,
  salud: 7,
  cesantia: 0.6,
  ingresoMinimo: 553553,
  asignacionFamiliar: [
    { tope: 649039, monto: 22601 },
    { tope: 947990, monto: 13870 },
    { tope: 1478539, monto: 4382 },
  ],
}

/** Fila cruda de la tabla. */
export interface FilaParametro {
  codigo: string
  valor: number | string
  vigente_desde: string | null
  nota: string | null
  updated_at: string
}

export function validarParametro(codigo: string, valor: unknown): { ok: true; valor: number } | { ok: false; error: string } {
  const def = DEFINICIONES.find((d) => d.codigo === codigo)
  if (!def) return { ok: false, error: 'Parámetro desconocido' }
  const n = typeof valor === 'number' ? valor : Number(valor)
  if (!Number.isFinite(n)) return { ok: false, error: 'El valor debe ser un número' }
  if (n < def.min || n > def.max) {
    return { ok: false, error: `${def.etiqueta} debe estar entre ${def.min} y ${def.max}` }
  }
  if (def.entero && !Number.isInteger(n)) return { ok: false, error: `${def.etiqueta} debe ser un número entero` }
  return { ok: true, valor: n }
}

export function parametrosDesdeFilas(filas: FilaParametro[] | null | undefined): Parametros {
  const mapa = new Map<string, number>()
  for (const f of filas ?? []) {
    const n = Number(f.valor)
    if (validarParametro(f.codigo, n).ok) mapa.set(f.codigo, n)
  }
  const iva = mapa.get('iva_tasa')
  return {
    ivaTasa: iva != null ? iva / 100 : PARAMETROS_RESPALDO.ivaTasa,
    diaCorte: mapa.get('f29_dia_corte') ?? PARAMETROS_RESPALDO.diaCorte,
    afp: mapa.get('afp_tasa') ?? PARAMETROS_RESPALDO.afp,
    salud: mapa.get('salud_tasa') ?? PARAMETROS_RESPALDO.salud,
    cesantia: mapa.get('cesantia_tasa') ?? PARAMETROS_RESPALDO.cesantia,
    ingresoMinimo: mapa.get('ingreso_minimo') ?? PARAMETROS_RESPALDO.ingresoMinimo,
    asignacionFamiliar: PARAMETROS_RESPALDO.asignacionFamiliar.map((t, i) => ({
      tope: mapa.get(`asigfam_tope_${i + 1}`) ?? t.tope,
      monto: mapa.get(`asigfam_monto_${i + 1}`) ?? t.monto,
    })),
  }
}

/** Cliente mínimo necesario (sirve con el cliente del usuario o el admin). */
interface ClienteLectura {
  from: (tabla: string) => {
    select: (cols: string) => PromiseLike<{ data: unknown; error: unknown }>
  }
}

/** Lee los parámetros; ante cualquier error devuelve los valores de respaldo. */
export async function cargarParametros(supabase: unknown): Promise<Parametros> {
  try {
    const { data, error } = await (supabase as ClienteLectura)
      .from('parametros_tributarios')
      .select('codigo, valor, vigente_desde, nota, updated_at')
    if (error) return PARAMETROS_RESPALDO
    return parametrosDesdeFilas(data as FilaParametro[])
  } catch {
    return PARAMETROS_RESPALDO
  }
}
