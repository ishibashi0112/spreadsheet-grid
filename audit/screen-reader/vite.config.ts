// スクリーンリーダーの台本が開くページを、静的なファイルに書き出す設定(出力は .dist/)。ライブラリのソースを直接読む。
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
export default defineConfig({
  root: `${REPO}/audit/screen-reader/app`,
  base: './',
  cacheDir: `${REPO}/node_modules/.vite-screen-reader`,
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@ishibashi0112\/spreadsheet-grid$/, replacement: `${REPO}/packages/react/src/index.ts` },
      { find: /^@ishibashi0112\/spreadsheet-grid\/style\.css$/, replacement: `${REPO}/packages/react/src/styles.css` },
      { find: /^@ishibashi0112\/spreadsheet-grid\/locales\/en$/, replacement: `${REPO}/packages/react/src/locales/en.ts` },
    ],
    dedupe: ['react', 'react-dom'],
  },
  server: { port: 5191, strictPort: true, host: '127.0.0.1', fs: { allow: [REPO] } },
  build: { outDir: `${REPO}/audit/screen-reader/.dist`, emptyOutDir: true },
  logLevel: 'warn',
});