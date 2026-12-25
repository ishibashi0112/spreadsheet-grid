import * as React from 'react'; import { renderToString } from 'react-dom/server'; import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid'
export const Cfg = {
  plain: {}, all: { pagination: true, headerFilters: true, enableRowSelection: true, totalRow: true, showRowNumbers: true, find: { replace: true }, theme: 'auto', cellNotes: [], onCellNotesChange() {} },
  noheight: { height: undefined }, pct: { height: '100%' }, cardopen: { detailRow: { height: 80, render: () => React.createElement('b', null, 'x') } },
}