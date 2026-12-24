import { fileURLToPath } from 'node:url'
import solid from '@solidjs/vite-plugin'
import { defineConfig } from 'vite'
const full = process.env.ENTRY === 'full'
export default defineConfig({ plugins: [solid({ ssr: true })],
  resolve: { alias: full ? [{ find: /^@ishibashi0112\/spreadsheet-grid-solid\/lazy$/, replacement: fileURLToPath(new URL('./src/fullShim.ts', import.meta.url)) }] : [] },
  cacheDir: 'node_modules/.vite-ssr-' + (full ? 'full' : 'lazy') })
