// Solid 版の入口です(React 版の index(全部入り)と /lite を 1 つにまとめたもの)。公開する関数と型は React 版と同じ名前で、
//   描画の型だけが Solid の JSX.Element / JSX.CSSProperties です(model/gridTypes.ts の SolidGridTypes)。
//   - 全部入りの SpreadsheetGrid と、機能を選んで組み込む createSpreadsheetGrid + 機能の部品を同じ入口から出します。
//     使わないものは束ねたときに消えます(機能の部品とプリセットはモジュール直下の呼び出しに /* @__PURE__ */ を付けている。
//     React 版は全部入りと /lite でチャンクを共有させないために入口を分けたが、Solid 版は 1 つのビルドなので分けない)。
//   - `/ai`(GridAskBar)は別の入口 src/ai.ts です(React 版と同じ。段 3-1)。
//   - 追加(後から読む入口 段 6): `/lazy`(全部入りと同じ使い方で、使う機能だけを後から読む SpreadsheetGrid)は別の入口
//     src/lazy.ts で、別のビルドです(vite.lazy.config.ts。全部入りとチャンクを共有しない)。
export { SpreadsheetGrid } from './fullGrid';
export { createSpreadsheetGrid } from './createSpreadsheetGrid';
export type { CreateSpreadsheetGridOptions } from './createSpreadsheetGrid';
export type { GridFeature, GridFeatureName, GridFeatures } from './features/types';
// 機能の部品(名前は「機能セットのキー + Feature」。開発時の警告が足すべき部品をこの名前で知らせる)。
export { exportFeature } from './features/export';
export { autoHeightFeature } from './features/autoHeight';
export { rowHeightsFeature } from './features/rowHeights';
export { conditionalFormatFeature } from './features/conditionalFormat';
export { totalRowFeature } from './features/totalRow';
export { pinnedRowsFeature } from './features/pinnedRows';
export { columnGroupsFeature } from './features/columnGroups';
export { headerFiltersFeature } from './features/headerFilters';
export { selectionAggregatesFeature } from './features/selectionAggregates';
export { scrollHintFeature } from './features/scrollHint';
export { motionExtrasFeature } from './features/motionExtras';
export { findFeature } from './features/find';
export { findReplaceFeature } from './features/findReplace';
export { richCopyFeature } from './features/richCopy';
export { imeDirectInputFeature } from './features/imeDirectInput';
export { selectSearchFeature } from './features/selectSearch';
export { dateTimeEditorsFeature } from './features/dateTimeEditors';
export { multiSelectFeature } from './features/multiSelect';
export { changeTrackingFeature } from './features/changeTracking';
export { diffViewFeature } from './features/diffView';
export { rangeDecorationsFeature } from './features/rangeDecorations';
export { paginationFeature } from './features/pagination';
export { cellSpanFeature } from './features/cellSpan';
export { multiRangeSelectionFeature } from './features/multiRangeSelection';
export { rowEditFeature } from './features/rowEdit';
export { advancedFilterFeature } from './features/advancedFilter';
export { printFeature } from './features/print';
export { excelShortcutsFeature } from './features/excelShortcuts';
export { newRowFeature } from './features/newRow';
export { treeDataFeature } from './features/treeData';
export { columnAutosizeFeature } from './features/columnAutosize';
export { columnReorderFeature } from './features/columnReorder';
export { rowDragFeature } from './features/rowDrag';
export { fillHandleFeature } from './features/fillHandle';
export { contextMenuFeature } from './features/contextMenu';
export { standardContextMenuFeature } from './features/standardContextMenu';
export { cellNotesFeature } from './features/cellNotes';
export { touchFeature } from './features/touch';
export { cardViewFeature } from './features/cardView';
export { filteringFeature } from './features/filtering';
export { columnMenuFeature } from './features/columnMenu';
export { toolPanelFeature } from './features/toolPanel';
export { groupingFeature } from './features/grouping';
export { labelRowFeature } from './features/labelRow';
export { serverSideFeature } from './features/serverSide';
// よく使う機能の組み合わせ(React 版の /lite の standardFeatures と同じ 5 機能)。
export { standardFeatures } from './features/standard';

// コンポーネント以外の公開物(関数と型)は後から読む入口(lazy)と共通です(common.ts)。
export * from './common';