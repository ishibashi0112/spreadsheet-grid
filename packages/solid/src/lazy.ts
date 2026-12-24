// 追加(後から読む入口 段 6): 入口 `/lazy` です(React 版の src/lazy.ts と同じ)。全部入りと同じ props・ハンドル・型の
//   SpreadsheetGrid が、props が使う機能だけを後から読み込みます(使わない機能のコードは読まない)。dist は全部入りの入口とは
//   別のビルド(vite.lazy.config.ts と scripts/build-source.mjs の 2 つ目)で、機能ごとのチャンクを持ちます。全部入りの入口とは
//   チャンクを共有しないので、同じアプリで混ぜると共通部分が二重に入ります。
//   createSpreadsheetGrid と機能の部品は全部入りの入口(`@ishibashi0112/spreadsheet-grid-solid`)から使います(React 版の /lite と
//   同じく、/lazy には入れない)。
export { LazySpreadsheetGrid as SpreadsheetGrid } from './lazySpreadsheetGrid';
export type { GridFeatureLoadError, LazySpreadsheetGridProps } from './lazySpreadsheetGrid';
export { preloadGridFeatures } from './lazyFeatureLoader';
export type { GridFeatureName } from './features/types';
// コンポーネント以外の公開物(関数と型)は全部入りの入口と共通です。
export * from './common';