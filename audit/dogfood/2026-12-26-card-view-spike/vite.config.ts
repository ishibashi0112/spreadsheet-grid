// カード表示(view="cards")の試作のアプリです。ライブラリのソースを直接読みます(監査ハーネスと同じ形)。
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const REPO = fileURLToPath(new URL('../../..', import.meta.url)).replace(/\/$/, '');
export default defineConfig({
  base: './',
  cacheDir: `${REPO}/node_modules/.vite-card-spike`,
  plugins: [react()],
  resolve: {
    alias: [{ find: /^@ishibashi0112\/spreadsheet-grid$/, replacement: `${REPO}/packages/react/src/index.ts` }],
    dedupe: ['react', 'react-dom'],
  },
  server: { port: 5195, strictPort: true, host: '127.0.0.1', fs: { allow: [REPO] } },
  build: { outDir: '/tmp/card-spike-dist', emptyOutDir: true },
  logLevel: 'warn',
});
