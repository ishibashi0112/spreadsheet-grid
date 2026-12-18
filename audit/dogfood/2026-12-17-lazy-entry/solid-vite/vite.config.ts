import { fileURLToPath } from 'node:url'
import solid from '@solidjs/vite-plugin'
import { defineConfig } from 'vite'

// ENTRY=full のときは `/lazy` の import を全部入りの入口へ差し替える(同じことが全部入りでも起きるかの比較用)。
const full = process.env.ENTRY === 'full'

export default defineConfig({
  plugins: [solid()],
  resolve: {
    alias: full
      ? [
          {
            find: /^@ishibashi0112\/spreadsheet-grid-solid\/lazy$/,
            replacement: fileURLToPath(new URL('./src/fullShim.ts', import.meta.url)),
          },
        ]
      : [],
  },
  server: { port: 4303, strictPort: true },
  preview: { port: 4303, strictPort: true },
  build: {
    outDir: full ? 'dist-full' : 'dist',
    manifest: true,
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL('./index.html', import.meta.url)),
        minimal: fileURLToPath(new URL('./minimal.html', import.meta.url)),
        hello: fileURLToPath(new URL('./hello.html', import.meta.url)),
      },
    },
  },
})