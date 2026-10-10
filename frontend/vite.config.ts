import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    // Chunking manuel : sépare les libs lourdes du vendor principal pour
    // que les pages qui n'utilisent pas markdown / animation ne paient pas
    // leur coût au premier paint.
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react':    ['react', 'react-dom', 'react-router-dom'],
          'vendor-motion':   ['framer-motion'],
          'vendor-markdown': ['react-markdown', 'remark-gfm', 'rehype-highlight'],
          'vendor-charts':   ['recharts'],
          'vendor-leaflet':  ['leaflet', 'react-leaflet'],
          'vendor-icons':    ['lucide-react'],
          'vendor-i18n':     ['i18next', 'react-i18next', 'i18next-browser-languagedetector'],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      // Toutes les routes API backend proxifiées vers neuro-api :3000
      '/auth': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/v1': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        // ws: true permet à Vite de proxifier l'upgrade WebSocket sur
        // /v1/answer/ws (et tout autre WS sous /v1).
        ws: true,
      },
      '/dashboard': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/admin': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      // SSE public (démo Answer sur /product/answer, neuro-web stream/chat).
      // Sans ce proxy, le fetch tombe sur la SPA Vite, renvoie du HTML, et
      // le parsing SSE plante → "Unknown error" côté frontend.
      '/public': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      // Permalink HTML public (réponses partagées via /r/:slug).
      '/r': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/metrics': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
})
