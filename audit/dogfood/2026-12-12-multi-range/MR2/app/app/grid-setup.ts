'use client';

// /lite で使う機能だけを束ねたグリッド(モジュールの先頭で 1 回だけ作る)
import {
  createSpreadsheetGrid,
  standardFeatures,
  multiRangeSelectionFeature,
  selectionAggregatesFeature,
  contextMenuFeature,
  standardContextMenuFeature,
  fillHandleFeature,
  excelShortcutsFeature,
  findFeature,
  findReplaceFeature,
  motionExtrasFeature,
  changeTrackingFeature,
} from '@ishibashi0112/spreadsheet-grid/lite';

export const InventoryGrid = createSpreadsheetGrid({
  features: {
    ...standardFeatures,
    multiRangeSelection: multiRangeSelectionFeature,
    selectionAggregates: selectionAggregatesFeature,
    contextMenu: contextMenuFeature,
    standardContextMenu: standardContextMenuFeature,
    fillHandle: fillHandleFeature,
    excelShortcuts: excelShortcutsFeature,
    find: findFeature,
    findReplace: findReplaceFeature,
    motionExtras: motionExtrasFeature,
    changeTracking: changeTrackingFeature,
  },
});
