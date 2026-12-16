'use client';
import {
  createSpreadsheetGrid,
  standardFeatures,
  contextMenuFeature,
  standardContextMenuFeature,
  excelShortcutsFeature,
  multiRangeSelectionFeature,
  dateTimeEditorsFeature,
} from '@ishibashi0112/spreadsheet-grid/lite';

// standardFeatures + 右クリック(Excel のキー・複数の範囲・カレンダーの部品は入れない)
export const LiteStd = createSpreadsheetGrid({
  features: { ...standardFeatures, contextMenu: contextMenuFeature, standardContextMenu: standardContextMenuFeature },
});
// 3 つの部品を足した形
export const LitePlus = createSpreadsheetGrid({
  features: {
    ...standardFeatures,
    contextMenu: contextMenuFeature,
    standardContextMenu: standardContextMenuFeature,
    excelShortcuts: excelShortcutsFeature,
    multiRangeSelection: multiRangeSelectionFeature,
    dateTimeEditors: dateTimeEditorsFeature,
  },
});
