import {
  cellSpanFeature, columnAutosizeFeature, columnGroupsFeature, columnMenuFeature, contextMenuFeature, createSpreadsheetGrid, fillHandleFeature, filteringFeature,
  motionExtrasFeature, rowDragFeature, rowEditFeature, selectionAggregatesFeature, serverSideFeature, standardContextMenuFeature, touchFeature,
} from '@ishibashi0112/spreadsheet-grid/lite';

const ordersBase = { serverSide: serverSideFeature, filtering: filteringFeature, columnMenu: columnMenuFeature, columnAutosize: columnAutosizeFeature, motionExtras: motionExtrasFeature, selectionAggregates: selectionAggregatesFeature };
const linesBase = { rowEdit: rowEditFeature, rowDrag: rowDragFeature, columnGroups: columnGroupsFeature, cellSpan: cellSpanFeature, motionExtras: motionExtrasFeature };
const menus = { contextMenu: contextMenuFeature, standardContextMenu: standardContextMenuFeature };

// 受注の一覧
export const OrdersGrid = createSpreadsheetGrid({ features: { ...ordersBase, ...menus, touch: touchFeature } });
// 明細
export const LinesGrid = createSpreadsheetGrid({ features: { ...linesBase, ...menus, fillHandle: fillHandleFeature, touch: touchFeature } });

// 入れ忘れの構成(?lack=touch / context / standard / fill)
export const OrdersNoTouch = createSpreadsheetGrid({ features: { ...ordersBase, ...menus } });
export const LinesNoTouch = createSpreadsheetGrid({ features: { ...linesBase, ...menus, fillHandle: fillHandleFeature } });
export const OrdersNoContext = createSpreadsheetGrid({ features: { ...ordersBase, touch: touchFeature } });
export const LinesNoContext = createSpreadsheetGrid({ features: { ...linesBase, fillHandle: fillHandleFeature, touch: touchFeature } });
export const OrdersNoStandard = createSpreadsheetGrid({ features: { ...ordersBase, contextMenu: contextMenuFeature, touch: touchFeature } });
export const LinesNoStandard = createSpreadsheetGrid({ features: { ...linesBase, contextMenu: contextMenuFeature, fillHandle: fillHandleFeature, touch: touchFeature } });
export const LinesNoFill = createSpreadsheetGrid({ features: { ...linesBase, ...menus, touch: touchFeature } });
