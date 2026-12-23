import { createSignal } from 'solid-js'
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid-solid'
import { bag } from './Ledger'
type R = { id: string } & Record<string, string | number>
const make = (n: number, c: number): R[] => Array.from({ length: n }, (_, r) => {
  const o: R = { id: `k${r}` }
  for (let i = 0; i < c; i++) o[`c${i}`] = i % 4 === 0 ? r * 100 + i : `r${r}c${i}`
  return o
})
const columns: GridColumn<R>[] = Array.from({ length: 60 }, (_, i) => ({
  key: `c${i}`, title: `列${i}`, width: 90 + (i % 3) * 20, pinned: i === 0 ? 'left' as const : undefined, editable: true, editor: i % 4 === 0 ? { type: 'number' as const } : undefined, filterType: i % 4 ? 'text' as const : 'number' as const,
  aggFunc: i % 8 === 4 ? 'sum' as const : undefined, conditionalFormat: i === 8 ? { dataBar: {} } : undefined,
  renderCell: i % 10 === 3 ? (ctx) => <b>{String(ctx.value)}</b> : undefined,
}))
export function Big() {
  let grid!: SpreadsheetGridHandle<R>
  const [rows, setRows] = createSignal(make(100_000, 60))
  const log: unknown[] = []
  Object.assign(bag, { rows, log })
  Object.defineProperty(bag, 'grid', { configurable: true, get: () => grid })
  return <SpreadsheetGrid ref={grid} height={560} rows={rows()} onRowsChange={(n) => setRows(n)} columns={columns} rowKeyGetter={(r) => r.id} headerFilters trackChanges totalRow fillHandle find={{ replace: true }} enableContextMenu="standard"
    onCellClick={(p) => log.push(['click', p.rowKey, p.columnKey])} />
}
