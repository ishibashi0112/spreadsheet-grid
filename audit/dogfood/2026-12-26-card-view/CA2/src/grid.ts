import {
  cardViewFeature, changeTrackingFeature, columnAutosizeFeature, columnMenuFeature, conditionalFormatFeature, createSpreadsheetGrid,
  dateTimeEditorsFeature, exportFeature, filteringFeature, groupingFeature, labelRowFeature, multiSelectFeature,
  rowEditFeature, selectSearchFeature, serverSideFeature, toolPanelFeature, paginationFeature,
} from '@ishibashi0112/spreadsheet-grid/lite'

const full = {
  filtering: filteringFeature, toolPanel: toolPanelFeature, columnMenu: columnMenuFeature, columnAutosize: columnAutosizeFeature,
  cardView: cardViewFeature, serverSide: serverSideFeature, selectSearch: selectSearchFeature, multiSelect: multiSelectFeature,
  dateTimeEditors: dateTimeEditorsFeature, rowEdit: rowEditFeature, changeTracking: changeTrackingFeature, grouping: groupingFeature,
  labelRow: labelRowFeature, conditionalFormat: conditionalFormatFeature, export: exportFeature, pagination: paginationFeature,
}
export const Grid = createSpreadsheetGrid({ features: full })
/** 入れ忘れを試す: ?omit=cardView,multiSelect */
const omit = (new URLSearchParams(location.search).get('omit') ?? '').split(',').filter(Boolean)
export const TrialGrid = omit.length === 0 ? Grid : createSpreadsheetGrid({
  features: Object.fromEntries(Object.entries(full).filter(([k]) => !omit.includes(k))) as Partial<typeof full>,
})