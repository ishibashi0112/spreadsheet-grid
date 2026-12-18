import { defineConfig } from 'vite'
import solidPlugin from '@solidjs/vite-plugin'

export default defineConfig({
  plugins: [solidPlugin()],
  build: { target: 'es2022', sourcemap: false },
})