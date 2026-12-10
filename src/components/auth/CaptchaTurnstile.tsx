'use client'

import { forwardRef } from 'react'
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile'

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY

/** true cuando hay clave de sitio configurada: los formularios exigen el token. */
export const CAPTCHA_ACTIVO = !!SITE_KEY

type Props = {
  onToken: (token: string | undefined) => void
}

/**
 * Widget de Cloudflare Turnstile. Si no hay NEXT_PUBLIC_TURNSTILE_SITE_KEY no
 * renderiza nada y los formularios funcionan sin captcha (útil en desarrollo y
 * para desplegar antes de activar la protección en Supabase).
 * Los tokens son de un solo uso: tras un intento fallido llama reset() por ref.
 */
export const CaptchaTurnstile = forwardRef<TurnstileInstance, Props>(function CaptchaTurnstile(
  { onToken },
  ref,
) {
  if (!SITE_KEY) return null
  return (
    <div className="flex justify-center">
      <Turnstile
        ref={ref}
        siteKey={SITE_KEY}
        options={{ language: 'es', theme: 'light' }}
        onSuccess={(token) => onToken(token)}
        onExpire={() => onToken(undefined)}
        onError={() => onToken(undefined)}
      />
    </div>
  )
})
