import solid from '@solidjs/vite-plugin'
import { defineConfig } from 'vite'

// ENTRY=lazy のとき、全部入りの入口 `.` の import を `/lazy` に差し替える(「. を /lazy に替えたら」の模擬)
const lazy = process.env.ENTRY === 'lazy'
export default defineConfig({
  plugins: [solid()],
  resolve: {
    alias: lazy ? [{ find: /^@ishibashi0112\/spreadsheet-grid-solid$/, replacement: '@ishibashi0112/spreadsheet-grid-solid/lazy' }] : [],
  },
  cacheDir: lazy ? 'node_modules/.vite-lazy' : 'node_modules/.vite-full',
  build: { outDir: lazy ? 'dist-lazy' : 'dist-full', manifest: true },
})
