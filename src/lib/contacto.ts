/** Datos de contacto públicos de iContabilidad (un solo lugar para cambiarlos). */
export const CONTACTO_EMAIL = 'claudio@claunet.cl'
/** Número de WhatsApp en formato internacional, solo dígitos (sin +, espacios ni guiones). */
export const CONTACTO_WHATSAPP = '56982540503'
export const CONTACTO_WHATSAPP_TEXTO = 'Hola, quiero probar iContabilidad.'

export function enlaceWhatsApp(texto: string = CONTACTO_WHATSAPP_TEXTO): string {
  return `https://wa.me/${CONTACTO_WHATSAPP}?text=${encodeURIComponent(texto)}`
}
