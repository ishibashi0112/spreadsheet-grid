// 追加(後から読む入口 2026-12-17): 入口 `/lazy` です。全部入りと同じ props・ハンドル・型の SpreadsheetGrid が、props が使う
//   機能だけを後から読み込みます(使わない機能のコードは読まない)。dist は /lite と同じビルド(vite.lite.config.ts)で、機能ごとの
//   チャンクを /lite と共有します。Turbopack は読み込んだモジュールの import をすべて残すので、この入口は再エクスポートだけにします
//   (/lite と同じ。size:check が検査)。全部入りの入口とはチャンクを共有しないので、同じアプリで混ぜると共通部分が二重に入ります。
export { LazySpreadsheetGrid as SpreadsheetGrid } from './lazySpreadsheetGrid';
export type { GridFeatureLoadError, LazySpreadsheetGridProps } from './lazySpreadsheetGrid';
export { preloadGridFeatures } from './lazyFeatureLoader';
export type { GridFeatureName } from './features/types';
// コンポーネント以外の公開物(関数と型)は全部入りの入口と共通です。
export * from './common';