// 監査ハーネス用の Vite 設定です(ゲート対象外。ライブラリのソースを直接 import して Chromium で動かします)。
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
// 追加(後から読む入口 2026-12-17): SSG_AUDIT_LAZY=1 で、本体の入口を `/lazy`(packages/react/src/lazy.ts)に替えて同じテストを
//   回す(props が使う機能だけを後から読む SpreadsheetGrid。先読みはしない)。port 5183 と別の cacheDir なので、既定のサーバーと
//   並べて動かせる(t-diff.mjs で全部入りと比べる)。
const LAZY = process.env.SSG_AUDIT_LAZY === '1';
// 追加(見た目なしの CSS 2026-12-21): SSG_AUDIT_BASE_CSS=1 で、グリッドの CSS を `style.base.css`(表の面の見た目を外した CSS。
//   packages/react/dist/style.base.css なので先に `vp run build:lib`)に替えて同じテストを回す。外すのは見た目だけなので、
//   動き(選択・編集・スクロール・ポップアップ)は既定の CSS と同じに通るはず。port 5187 と別の cacheDir なので、既定の
//   サーバーと並べて動かせる。
const BASE_CSS = process.env.SSG_AUDIT_BASE_CSS === '1';
const CSS_FILE = BASE_CSS ? `${REPO}/packages/react/dist/style.base.css` : `${REPO}/packages/react/src/styles.css`;
const CACHE_SUFFIX = `${LAZY ? '-lazy' : ''}${BASE_CSS ? '-base' : ''}`;
export default defineConfig({
  ...(CACHE_SUFFIX !== '' ? { cacheDir: `${REPO}/node_modules/.vite-audit-harness${CACHE_SUFFIX}` } : {}),
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@ishibashi0112\/spreadsheet-grid$/, replacement: `${REPO}/packages/react/src/${LAZY ? 'lazy' : 'index'}.ts` },
      { find: /^@ishibashi0112\/spreadsheet-grid\/style\.css(\?inline)?$/, replacement: `${CSS_FILE}$1` },
      // ソースの GridShell.tsx も `import './styles.css'` で既定の CSS を読むので、見た目なしで回すときはそれも差し替える
      //   (./styles.css を読むのはライブラリでは GridShell.tsx だけ)。
      ...(BASE_CSS ? [{ find: /^\.\/styles\.css$/, replacement: CSS_FILE }] : []),
      // 追加(英語対応): 英語の文言の入口(?lang=en)。
      { find: /^@ishibashi0112\/spreadsheet-grid\/locales\/en$/, replacement: `${REPO}/packages/react/src/locales/en.ts` },
      // 追加(1.14.0): AI エージェントの道具の入口(t-agent-tools)。
      { find: /^@ishibashi0112\/spreadsheet-grid\/ai$/, replacement: `${REPO}/packages/react/src/ai.ts` },
      // 追加(2.6.0): 画面と AI の見え方の検査 findAiGaps(t-ai-custom)。
      { find: /^@ishibashi0112\/spreadsheet-grid\/testing$/, replacement: `${REPO}/packages/react/src/testing/index.ts` },
      // 追加(2026-12-27): BOM(部品構成表)の計算の部分(bom/ のページ。t-bom)。
      { find: /^@ishibashi0112\/spreadsheet-grid-bom$/, replacement: `${REPO}/packages/bom/src/index.ts` },
    ],
    dedupe: ['react', 'react-dom'],
  },
  server: {
    port: BASE_CSS ? 5187 : LAZY ? 5183 : 5177,
    strictPort: true,
    host: '127.0.0.1',
    fs: { allow: [REPO] },
  },
  logLevel: 'warn',
});