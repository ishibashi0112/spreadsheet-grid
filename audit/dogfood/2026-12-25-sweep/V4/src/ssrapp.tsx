import * as React from 'react'
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid'
import { SpreadsheetGrid as Lazy } from '@ishibashi0112/spreadsheet-grid/lazy'
import { cols, mk } from './data'
const rows = mk(300).map((r, i) => ({ ...r, dt: new Date(Date.UTC(2026, 11, 1 + (i % 20), 20)), date: r.date }))
const x = cols.map((c) => c.key === 'price' ? { ...c, valueFormatter: ({ value }: any) => Number(value).toLocaleString('en-US') } : c) as any
const base = { rows, columns: x, rowKeyGetter: (r: any) => r.id, height: 400, onRowsChange() {} } as any
export const App = ({ s }: { s: string }) => {
  const P: any = { plain: {}, all: { pagination: true, headerFilters: true, enableRowSelection: true, totalRow: true, showRowNumbers: true, find: { replace: true }, theme: 'auto', cellNotes: [], onCellNotesChange() {} }, noh: { height: undefined }, pct: { height: '100%' }, detail: { detailRow: { height: 80, defaultExpanded: true, render: () => <b>x</b> } }, group: { rowGroup: undefined, columns: x.map((c: any) => c.key === 'cat' ? { ...c, rowGroup: true } : c) }, dt: { columns: [...x.slice(0, 2), { key: 'dt', title: '日時', width: 200, editable: true, editor: { type: 'date' }, filterType: 'dateSet' }, { key: 'time', title: '時', width: 100, editor: { type: 'time' }, editable: true }], initialState: { filters: { columnFilters: { dt: { kind: 'date', preset: 'today' } } } } }, tree: { treeData: { getParentKey: (r: any) => (Number(r.id.slice(1)) % 5 ? 'r' + (Math.floor(Number(r.id.slice(1)) / 5) * 5) : null), column: 'name' } }, loading: { loading: true, rows: [] } }
  if (s === 'two') return <><SpreadsheetGrid {...base} /><SpreadsheetGrid {...base} {...P.all} /></>
  if (s === 'lazy') return <Lazy {...base} {...P.all} />
  return <SpreadsheetGrid {...base} {...P[s]} />
}
export const names = ['plain', 'all', 'noh', 'pct', 'detail', 'group', 'dt', 'tree', 'loading', 'two', 'lazy']