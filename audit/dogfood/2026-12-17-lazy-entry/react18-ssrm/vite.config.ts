import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// GRID_ENTRY=full(か --mode full)で全部入りの入口、既定は /lazy。
// アプリのコードは '@grid' からだけ import するので、入口を切り替えても同じコードで比べられる。
export default defineConfig(({ mode }) => {
  const entry = process.env.GRID_ENTRY === 'full' || mode === 'full' ? 'full' : 'lazy'
  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@grid': fileURLToPath(new URL(`./src/entry-${entry}.ts`, import.meta.url)),
      },
    },
    build:
      mode === 'baseline'
        ? { outDir: 'dist-baseline', rollupOptions: { input: 'baseline.html' } }
        : mode === 'gridonly'
        ? { outDir: entry === 'full' ? 'dist-gridonly-full' : 'dist-gridonly-lazy', rollupOptions: { input: 'gridonly.html' } }
        : { outDir: entry === 'full' ? 'dist-full' : 'dist' },
    server: { port: 4304, strictPort: true },
    preview: { port: 4304, strictPort: true },
  }
})
