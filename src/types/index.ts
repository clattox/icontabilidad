export type Plan = 'free' | 'basico' | 'pro'

export interface Perfil {
  id: string
  nombre: string
  email: string
  plan: Plan
  max_empresas: number
  activo: boolean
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
  created_at: string
  updated_at: string
}

export type TipoDocumentoCV =
  | 'factura'
  | 'factura_exenta'
  | 'boleta'
  | 'nota_credito'
  | 'nota_debito'
  | 'otro'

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
