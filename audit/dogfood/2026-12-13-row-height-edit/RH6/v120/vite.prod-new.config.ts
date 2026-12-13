import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist-all',
    rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), new: resolve(import.meta.dirname, 'new.html') } },
  },
})
