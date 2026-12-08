import type { Metadata } from 'next'
import '@fontsource-variable/inter'
import './globals.css'

export const metadata: Metadata = {
  title: 'iContabilidad — Contabilidad para microempresas chilenas',
  description: 'Plataforma de contabilidad simplificada para contadores y microempresas chilenas',
  manifest: '/manifest.json',
}

export const viewport = {
  themeColor: '#002476',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="es">
      <body className="antialiased">{children}</body>
    </html>
  )
}
