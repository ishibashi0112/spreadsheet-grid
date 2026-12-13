import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: { port: 5804, strictPort: true, host: '127.0.0.1' },
  preview: { port: 5804, strictPort: true, host: '127.0.0.1' },
  build: { rollupOptions: { input: { main: resolve(__dirname, 'index.html'), min: resolve(__dirname, 'min.html'), min19: resolve(__dirname, 'min19.html') } } },
})
