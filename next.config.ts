import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      allowedOrigins: [
        'icontabilidad.claunet.cl',
        'conta.claunet.cl',
        'localhost:3000',
      ],
    },
  },
}

export default nextConfig
