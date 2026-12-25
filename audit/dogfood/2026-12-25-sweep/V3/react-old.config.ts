import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, ''); const OLD = process.env.V3_OLD!; const page = process.env.V3_PAGE ?? 'react'; const P = `${OLD}/node_modules/@ishibashi0112/spreadsheet-grid`;
export default defineConfig({ define: { 'process.env.NODE_ENV': '"development"' }, root: `${REPO}/audit/v3/${page}`, cacheDir: `${REPO}/node_modules/.vite-v3-old`, plugins: [react()],
  resolve: { alias: [{ find: /^@ishibashi0112\/spreadsheet-grid$/, replacement: `${P}/dist/index.js` }, { find: /^@ishibashi0112\/spreadsheet-grid\/style\.css$/, replacement: `${P}/dist/style.css` }, { find: /^react$/, replacement: `${OLD}/node_modules/react` }, { find: /^react-dom$/, replacement: `${OLD}/node_modules/react-dom` }, { find: /^react\/(.*)$/, replacement: `${OLD}/node_modules/react/$1` }, { find: /^react-dom\/(.*)$/, replacement: `${OLD}/node_modules/react-dom/$1` }] },
  build: { outDir: process.env.V3_OUT, emptyOutDir: true, minify: false }, logLevel: 'warn' });