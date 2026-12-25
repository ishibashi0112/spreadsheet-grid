import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const REPO = fileURLToPath(new URL('../../..', import.meta.url)).replace(/\/$/, '');
export default defineConfig({ define: { 'process.env.NODE_ENV': '"development"' },
  root: fileURLToPath(new URL('.', import.meta.url)),
  cacheDir: `${REPO}/node_modules/.vite-v3-ssrm`,
  plugins: [react()],
  resolve: { alias: [
    { find: /^@ishibashi0112\/spreadsheet-grid$/, replacement: `${REPO}/packages/react/src/index.ts` },
    { find: /^@ishibashi0112\/spreadsheet-grid\/style\.css$/, replacement: `${REPO}/packages/react/src/styles.css` },
  ], dedupe: ['react', 'react-dom'] },
  server: { port: 5344, strictPort: true, host: '127.0.0.1', fs: { allow: [REPO] }, hmr: false, watch: null as any },
  build: { outDir: '/tmp/audit28/v3-dist-ssrm', emptyOutDir: true, minify: false },
  logLevel: 'warn',
});