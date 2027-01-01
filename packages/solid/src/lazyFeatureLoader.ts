// 追加(後から読む入口 段 6): 入口 `/lazy` のグリッドが後から読む機能の読み込みです(ページで 1 つ。同じ機能を表ごとに
//   読み直さない。React 版の lazyFeatureLoader.ts と同じ)。機能ごとのファイルを動的 import で読みます(dist では入口 /lazy の
//   ビルドの機能ごとのチャンク)。
//   読み込みはグリッドの計算(memo や effect の compute)の外で始め、読み終えた部品(Promise の値)だけを持ちます(solid-js の
//   skills/solid-2.0 の SKILL.md「Never store a promise or import() created inside a compute in a cache that outlives it;
//   cache resolved values, or start the load outside.」。ハイドレーションは compute を、決着しない Promise / fetch で 1 回走らせる
//   ため)。
import {
  LAZY_FEATURE_NAMES,
  createLazyFeatureLoader,
  type LazyFeatureName,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/lazyFeatures';
import type { GridFeature, GridFeatureName } from './features/types';

// 後から読む機能の読み込み(機能ごとのチャンク)。
const FEATURE_LOADERS: {
  readonly [K in LazyFeatureName]: () => Promise<K extends GridFeatureName ? GridFeature<K> : unknown>;
} = {
  find: () => import('./features/find').then((module) => module.findFeature),
  findReplace: () => import('./features/findReplace').then((module) => module.findReplaceFeature),
  richCopy: () => import('./features/richCopy').then((module) => module.richCopyFeature),
  scrollHint: () => import('./features/scrollHint').then((module) => module.scrollHintFeature),
  totalRow: () => import('./features/totalRow').then((module) => module.totalRowFeature),
  pinnedRows: () => import('./features/pinnedRows').then((module) => module.pinnedRowsFeature),
  columnGroups: () => import('./features/columnGroups').then((module) => module.columnGroupsFeature),
  headerFilters: () => import('./features/headerFilters').then((module) => module.headerFiltersFeature),
  imeDirectInput: () => import('./features/imeDirectInput').then((module) => module.imeDirectInputFeature),
  selectSearch: () => import('./features/selectSearch').then((module) => module.selectSearchFeature),
  dateTimeEditors: () => import('./features/dateTimeEditors').then((module) => module.dateTimeEditorsFeature),
  multiSelect: () => import('./features/multiSelect').then((module) => module.multiSelectFeature),
  changeTracking: () => import('./features/changeTracking').then((module) => module.changeTrackingFeature),
  diffView: () => import('./features/diffView').then((module) => module.diffViewFeature),
  rangeDecorations: () => import('./features/rangeDecorations').then((module) => module.rangeDecorationsFeature),
  newRow: () => import('./features/newRow').then((module) => module.newRowFeature),
  pagination: () => import('./features/pagination').then((module) => module.paginationFeature),
  cellSpan: () => import('./features/cellSpan').then((module) => module.cellSpanFeature),
  rowEdit: () => import('./features/rowEdit').then((module) => module.rowEditFeature),
  advancedFilter: () => import('./features/advancedFilter').then((module) => module.advancedFilterFeature),
  print: () => import('./features/print').then((module) => module.printFeature),
  standardContextMenu: () =>
    import('./features/standardContextMenu').then((module) => module.standardContextMenuFeature),
  cellNotes: () => import('./features/cellNotes').then((module) => module.cellNotesFeature),
  touch: () => import('./features/touch').then((module) => module.touchFeature),
  cardView: () => import('./features/cardView').then((module) => module.cardViewFeature),
  conditionalFormat: () => import('./features/conditionalFormat').then((module) => module.conditionalFormatFeature),
  autoHeight: () => import('./features/autoHeight').then((module) => module.autoHeightFeature),
  rowHeights: () => import('./features/rowHeights').then((module) => module.rowHeightsFeature),
  labelRow: () => import('./features/labelRow').then((module) => module.labelRowFeature),
  grouping: () => import('./features/grouping').then((module) => module.groupingFeature),
  treeData: () => import('./features/treeData').then((module) => module.treeDataFeature),
  // 追加(/lazy の初回を軽くする 2026-12-28): 書かなくても効く機能のうち、同期で返すエクスポートを除いた 9 つ(表は待たずに描く)。
  filtering: () => import('./features/filtering').then((module) => module.filteringFeature),
  columnMenu: () => import('./features/columnMenu').then((module) => module.columnMenuFeature),
  toolPanel: () => import('./features/toolPanel').then((module) => module.toolPanelFeature),
  columnAutosize: () => import('./features/columnAutosize').then((module) => module.columnAutosizeFeature),
  columnReorder: () => import('./features/columnReorder').then((module) => module.columnReorderFeature),
  excelShortcuts: () => import('./features/excelShortcuts').then((module) => module.excelShortcutsFeature),
  multiRangeSelection: () => import('./features/multiRangeSelection').then((module) => module.multiRangeSelectionFeature),
  motionExtras: () => import('./features/motionExtras').then((module) => module.motionExtrasFeature),
  selectionAggregates: () => import('./features/selectionAggregates').then((module) => module.selectionAggregatesFeature),
  // Solid 版にはフックの順番の決まりが無いので、この 4 つもほかの機能と同じに読みます(React 版は入口がフックだけを最初から持つ)。
  fillHandle: () => import('./features/fillHandle').then((module) => module.fillHandleFeature),
  rowDrag: () => import('./features/rowDrag').then((module) => module.rowDragFeature),
  contextMenu: () => import('./features/contextMenu').then((module) => module.contextMenuFeature),
  serverSide: () => import('./features/serverSide').then((module) => module.serverSideFeature),
  // 追加(2027-01-01): 基本の部品(lazyBaseParts が受け取る)。
  clipboard: () => import('./features/clipboardPart').then((module) => module.clipboardPart),
  cellEditor: () => import('./features/cellEditorPart').then((module) => module.cellEditorPart),
};

export const featureLoader = /* @__PURE__ */ createLazyFeatureLoader<LazyFeatureName, unknown>(FEATURE_LOADERS);
// 基本の部品の名前は文字で書きます(core の型の名前を使うと、利用側が書き出す d.ts に core の内部のパスが出る)。
/**
 * `/lazy` のグリッドが後から読む機能を先に読み込みます(名前を省くとすべて)。テストで描いた直後に同期で表を確かめたいとき・
 * 画面を開く前の先読みに使います。どれかの読み込みに失敗したら reject します。
 */
export const preloadGridFeatures = (names?: readonly (GridFeatureName | 'clipboard' | 'cellEditor')[]): Promise<void> =>
  featureLoader.load(
    names === undefined ? LAZY_FEATURE_NAMES : LAZY_FEATURE_NAMES.filter((name) => names.includes(name)),
  );