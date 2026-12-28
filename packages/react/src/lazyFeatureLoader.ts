// 追加(後から読む入口 2026-12-17): 入口 `/lazy` のグリッドが後から読む機能の読み込みです(ページで 1 つ。同じ機能を表ごとに
//   読み直さない)。機能ごとのチャンクは /lite と同じもの(dist/lite/features/<名前>)を動的 import で読みます。
import {
  LAZY_FEATURE_NAMES,
  createLazyFeatureLoader,
  type LazyFeatureName,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/lazyFeatures';
import type { GridFeature, GridFeatureName } from './features/types';

// 後から読む機能の読み込み(/lite の機能ごとのチャンク)。
const FEATURE_LOADERS: { readonly [K in LazyFeatureName]: () => Promise<GridFeature<K>> } = {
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
  // 追加(段 4): フックの 4 つの機能(入口はフックだけを最初から持ち、ここで中身つきの部品を読む)。
  fillHandle: () => import('./features/fillHandle').then((module) => module.fillHandleFeature),
  rowDrag: () => import('./features/rowDrag').then((module) => module.rowDragFeature),
  contextMenu: () => import('./features/contextMenu').then((module) => module.contextMenuFeature),
  serverSide: () => import('./features/serverSide').then((module) => module.serverSideFeature),
  toolPanel: () => import('./features/late/toolPanel').then((module) => module.toolPanelLate as never),
  excelShortcuts: () => import('./features/excelShortcuts').then((module) => module.excelShortcutsFeature),
  multiRangeSelection: () => import('./features/multiRangeSelection').then((module) => module.multiRangeSelectionFeature),
  motionExtras: () => import('./features/motionExtras').then((module) => module.motionExtrasFeature),
  filtering: () => import('./features/late/filtering').then((module) => module.filteringLate as never),
  columnMenu: () => import('./features/late/columnMenu').then((module) => module.columnMenuLate as never),
  columnAutosize: () => import('./features/late/columnAutosize').then((module) => module.columnAutosizeLate as never),
  columnReorder: () => import('./features/late/columnReorder').then((module) => module.columnReorderLate as never),
  selectionAggregates: () => import('./features/late/selectionAggregates').then((module) => module.selectionAggregatesLate as never),
};

export const featureLoader = /* @__PURE__ */ createLazyFeatureLoader<LazyFeatureName, unknown>(FEATURE_LOADERS);
/**
 * `/lazy` のグリッドが後から読む機能を先に読み込みます(名前を省くとすべて)。テストで描いた直後に同期で表を確かめたいとき・
 * 画面を開く前の先読みに使います。どれかの読み込みに失敗したら reject します。
 */
export const preloadGridFeatures = (names?: readonly GridFeatureName[]): Promise<void> =>
  featureLoader.load(
    names === undefined ? LAZY_FEATURE_NAMES : LAZY_FEATURE_NAMES.filter((name) => names.includes(name)),
  );