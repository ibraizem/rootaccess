import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/v1/tts': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        timeout: 300000,
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            proxyReq.setHeader('Connection', 'keep-alive')
          })
        },
      },
      '/v1/chat': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        timeout: 120000,
      },
      '/public/neuro-web': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        timeout: 120000,
      },
    },
  },
})
