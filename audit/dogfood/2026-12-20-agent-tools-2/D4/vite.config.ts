import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// index.html = /lazy の入口、full.html = 全部入りの入口(同じ App)
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL('./index.html', import.meta.url)),
        full: fileURLToPath(new URL('./full.html', import.meta.url)),
      },
    },
  },
  server: { port: 5304, strictPort: true },
  preview: { port: 5304, strictPort: true },
})