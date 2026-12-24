import { createSignal, onSettled } from 'solid-js'
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid-solid/lazy'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
type Row = { id: string; name: string; qty: number; due: string }
const make = (n: number): Row[] => Array.from({ length: n }, (_, i) => ({ id: `S${i + 1}`, name: `商品 ${i + 1}`, qty: (i * 7) % 90, due: `2026-12-${String((i % 28) + 1).padStart(2, '0')}` }))
export function App(props: { mode: string }) {
  const m = props.mode
  const [rows, setRows] = createSignal<Row[]>(make(m.includes('few') ? 3 : 200))
  const columns: GridColumn<Row>[] = [
    { key: 'name', title: '品名', width: 160, pinned: 'left', editor: { type: 'text' } },
    { key: 'qty', title: '数量', width: 100, editor: { type: 'number' }, aggFunc: 'sum' },
    ...(m.includes('date') ? [{ key: 'due', title: '納期', width: 130, editor: { type: 'date' } } as GridColumn<Row>] : []),
  ]
  let grid: SpreadsheetGridHandle<Row> | undefined
  onSettled(() => { (window as any).__ref = grid ? 'handle' : String(grid) })
  return (
    <main>
      <SpreadsheetGrid ref={(h: any) => (grid = h)} rows={rows()} onRowsChange={setRows} columns={columns} rowKeyGetter={(r) => r.id}
        totalRow={m.includes('total')} pagination={m.includes('page')} />
      <p id="below">下の中身 {rows().length} 件</p>
    </main>
  )
}
