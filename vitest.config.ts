import { defineConfig } from 'vitest/config';

// 追加(V-1): 等価性ハーネスの恒久化用 vitest 設定です。
//   - 本番ビルド設定(vite.config.ts)は変更しません。テストは別グラフで回します。
//   - V-1 は純ロジック(verticalGeometry / sorting / filtering / selectOptions)のみで
//     React 非依存のため environment は node。将来 V-2(collector フック)を足すときは
//     該当テストだけ jsdom へ振り分けます(environmentMatchGlobs などで個別指定)。
//   - 追加(state #3): SpreadsheetGrid を render する結合テスト(.test.tsx)を拾うため、include を
//     ts/tsx 両対応にします。該当ファイルは先頭 docblock `// @vitest-environment jsdom` で個別に
//     jsdom へ振り分けます(本設定の既定 environment は node のまま)。
const REACT_SRC = new URL('./packages/react/src/', import.meta.url).pathname;

export default defineConfig({
  // 追加(BOM のテンプレート): テンプレートは表を npm の名前で import するので、ビルドの前でも動くように src へ向ける。
  resolve: {
    alias: [
      { find: /^@ishibashi0112\/spreadsheet-grid$/, replacement: `${REACT_SRC}index.ts` },
      { find: /^@ishibashi0112\/spreadsheet-grid\/locales\/en$/, replacement: `${REACT_SRC}locales/en.ts` },
      { find: /^@ishibashi0112\/spreadsheet-grid\/testing$/, replacement: `${REACT_SRC}testing/index.ts` },
    ],
  },
  test: {
    environment: 'node',
    // 変更(非依存化 ⑤-2): テストは packages/*/src 配下(core / react)。
    // 追加(BOM のテンプレート): 写して使う画面のテンプレートは packages/bom/templates にあります。
    include: ['packages/*/src/**/*.test.{ts,tsx}', 'packages/bom/templates/**/*.test.{ts,tsx}'],
    // 追加(Solid 版の試作): packages/solid は自分の vitest.config.ts(Solid の JSX 変換)で回すので、ここでは拾わない。
    exclude: ['**/node_modules/**', 'packages/solid/**'],
    // 追加(lazy-popups): React 版の jsdom テストで遅延読み込みのポップオーバー部品を先読みします。
    // 追加(後から読む機能): test:late のときは、全部入りの機能を描いた後に差し替える版でも回します(vitest.lateFeatures.ts)。
    setupFiles: ['./vitest.setup.ts', ...(process.env.SSG_LATE_FEATURES ? ['./vitest.lateFeatures.ts'] : [])],
    // 追加(デザインシステムのテーマ): vitest は既定で .css の import を空文字にするので、`?raw` で読む CSS だけは中身を
    // 通す(themes/themes.test.ts が style.css のトークン定義やデザインシステムの CSS と突き合わせる)。ふつうの CSS の
    // import は従来どおり空のまま。
    css: { include: [/\.css\?raw$/] },
  },
});