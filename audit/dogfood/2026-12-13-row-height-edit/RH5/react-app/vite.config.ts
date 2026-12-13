import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: { port: 5815, strictPort: true },
  preview: { port: 5815, strictPort: true },
})
