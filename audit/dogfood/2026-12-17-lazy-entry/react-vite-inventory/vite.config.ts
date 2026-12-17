import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// GRID_ENTRY=full で全部入りの入口、既定は /lazy の入口
const entry = process.env.GRID_ENTRY === 'full' ? 'gridEntry.full.ts' : process.env.GRID_ENTRY === 'none' ? 'gridEntry.none.ts' : 'gridEntry.lazy.ts';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@app/grid': fileURLToPath(new URL(`./src/${entry}`, import.meta.url)),
    },
  },
  server: { port: 4301, strictPort: true, host: '127.0.0.1' },
  preview: { port: 4301, strictPort: true, host: '127.0.0.1' },
});
