export type Plan = 'trial' | 'free' | 'basico' | 'pro'

export interface Perfil {
  id: string
  nombre: string
  email: string
  plan: Plan
  max_empresas: number
  activo: boolean
  trial_vence_el: string | null
  created_at: string
  updated_at: string
}

export interface Empresa {
  id: string
  contador_id: string
  rut: string
  razon_social: string
  giro: string | null
  direccion: string | null
  ciudad: string | null
  codigo: string | null
  ppm_tasa: number | null
  activa: boolean
  created_at: string
  updated_at: string
}

export interface Periodo {
  id: string
  empresa_id: string
  anio: number
  cerrado: boolean
  created_at: string
}

export interface PlanCuenta {
  id: string
  empresa_id: string
  codigo: string
  nombre: string
  tipo: 'activo' | 'pasivo' | 'resultado' | 'orden'
  naturaleza: 'ingreso' | 'gasto' | null
  activa: boolean
  created_at: string
}

export interface Movimiento {
  id: string
  periodo_id: string
  empresa_id: string
  fecha: string
  mes: number
  n_comprobante: string | null
  detalle: string
  cuenta_id: string
  debe: number
  haber: number
  asiento_id: string | null
  documento_cv_id: string | null
  pago_cv_id: string | null
  created_at: string
  updated_at: string
}

export type TipoDocumentoCV =
  | 'factura'
  | 'factura_exenta'
  | 'boleta'
  | 'boleta_honorarios'
  | 'nota_credito'
  | 'nota_debito'
  | 'otro'

export type FormaPago = 'efectivo' | 'transferencia' | 'tarjeta' | 'credito'

export interface DocumentoCV {
  id: string
  empresa_id: string
  periodo_id: string
  tipo: 'compra' | 'venta'
  tipo_doc: TipoDocumentoCV
  fecha: string
  mes: number
  folio: string | null
  rut_contraparte: string | null
  razon_social_contraparte: string | null
  neto: number
  exento: number
  iva: number
  total: number
  /** Solo boletas de honorarios: retención del documento. En ellas `exento` es el monto bruto y `total` el líquido. */
  retencion?: number | null
  cuenta_id: string | null
  forma_pago: FormaPago | null
  created_at: string
  updated_at: string
}

export interface Empleado {
  id: string
  empresa_id: string
  rut: string
  nombre: string
  cargo: string | null
  sueldo_base: number
  afp: string | null
  salud: string | null
  fecha_ingreso: string | null
  horas_jornada_diaria: number | null
  activo: boolean
  created_at: string
  updated_at: string
}

export interface Asistencia {
  id: string
  empresa_id: string
  empleado_id: string
  fecha: string
  hora_entrada: string | null
  hora_salida: string | null
  horas_trabajadas: number
  horas_extra: number
  notas: string | null
  created_at: string
  updated_at: string
}

export interface Liquidacion {
  id: string
  empresa_id: string
  empleado_id: string
  periodo_id: string
  mes: number
  sueldo_base: number
  gratificacion: number
  horas_extra: number
  bonos: number
  bonos_no_imponibles: number
  total_haberes: number
  porcentaje_afp: number
  monto_afp: number
  porcentaje_salud: number
  monto_salud: number
  porcentaje_cesantia: number
  monto_cesantia: number
  impuesto_unico: number
  otros_descuentos: number
  total_descuentos: number
  liquido_a_pago: number
  created_at: string
  updated_at: string
}

export interface FactorSii {
  id: string
  anio: number
  mes: number
  porcentaje_ppm: number
  factor_ppm: number
  porcentaje_retiro: number
  factor_retiro: number
}

export interface PagoCV {
  id: string
  empresa_id: string
  documento_id: string
  fecha: string
  monto: number
  medio: 'efectivo' | 'transferencia' | 'tarjeta'
  created_at: string
}

export interface F29Declarado {
  id: string
  empresa_id: string
  periodo_id: string
  mes: number
  declarado_at: string
  base_imponible: number
  debito_fiscal: number
  credito_fiscal: number
  remanente_anterior: number
  iva_a_pagar: number
  remanente_nuevo: number
  ppm_tasa: number | null
  ppm_monto: number
}
