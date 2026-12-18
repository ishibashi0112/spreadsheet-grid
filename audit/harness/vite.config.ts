// 監査ハーネス用の Vite 設定です(ゲート対象外。ライブラリのソースを直接 import して Chromium で動かします)。
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
// 追加(後から読む入口 2026-12-17): SSG_AUDIT_LAZY=1 で、本体の入口を `/lazy`(packages/react/src/lazy.ts)に替えて同じテストを
//   回す(props が使う機能だけを後から読む SpreadsheetGrid。先読みはしない)。port 5183 と別の cacheDir なので、既定のサーバーと
//   並べて動かせる(t-diff.mjs で全部入りと比べる)。
const LAZY = process.env.SSG_AUDIT_LAZY === '1';
export default defineConfig({
  ...(LAZY ? { cacheDir: `${REPO}/node_modules/.vite-audit-harness-lazy` } : {}),
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@ishibashi0112\/spreadsheet-grid$/, replacement: `${REPO}/packages/react/src/${LAZY ? 'lazy' : 'index'}.ts` },
      { find: /^@ishibashi0112\/spreadsheet-grid\/style\.css(\?inline)?$/, replacement: `${REPO}/packages/react/src/styles.css$1` },
      // 追加(英語対応): 英語の文言の入口(?lang=en)。
      { find: /^@ishibashi0112\/spreadsheet-grid\/locales\/en$/, replacement: `${REPO}/packages/react/src/locales/en.ts` },
      // 追加(1.14.0): AI エージェントの道具の入口(t-agent-tools)。
      { find: /^@ishibashi0112\/spreadsheet-grid\/ai$/, replacement: `${REPO}/packages/react/src/ai.ts` },
    ],
    dedupe: ['react', 'react-dom'],
  },
  server: {
    port: LAZY ? 5183 : 5177,
    strictPort: true,
    host: '127.0.0.1',
    fs: { allow: [REPO] },
  },
  logLevel: 'warn',
});