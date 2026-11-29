import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      allowedOrigins: ['conta.claunet.cl', 'localhost:3000'],
    },
  },
}

export default nextConfig
