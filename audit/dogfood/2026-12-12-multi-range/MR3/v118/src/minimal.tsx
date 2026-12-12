// 最小の再現: ?excel=1 / ?group=1 / ?newRow=1 / ?multi=0
import { StrictMode, useRef, useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid'
import '@ishibashi0112/spreadsheet-grid/style.css'

type Row = { id: number; dept: string; name: string; qty: number }
const q = new URLSearchParams(location.search)
const DEPTS = ['営業部', '経理部']
const initial: Row[] = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, dept: DEPTS[i % 2], name: `品目${i + 1}`, qty: (i + 1) * 10 }))
const columns: GridColumn<Row>[] = [
  { key: 'dept', title: '部門', width: 100, rowGroup: q.get('group') === '1' ? true : undefined },
  { key: 'name', title: '品名', width: 140 },
  { key: 'qty', title: '数量', width: 100, editor: { type: 'number' }, aggFunc: 'sum' },
]
const w = window as unknown as { __grid: SpreadsheetGridHandle<Row> | null; __rows: () => Row[]; __changes: { prev: Row[]; next: Row[] }[] }
function App() {
  const [rows, setRows] = useState(initial)
  const ref = useRef<SpreadsheetGridHandle<Row>>(null)
  const holder = useRef(rows)
  useEffect(() => { holder.current = rows; w.__grid = ref.current; w.__rows = () => holder.current; w.__changes ??= [] })
  return (
    <SpreadsheetGrid
      ref={ref}
      rows={rows}
      onRowsChange={(next) => { w.__changes.push({ prev: holder.current, next }); setRows(next) }}
      columns={columns}
      rowKeyGetter={(r) => r.id}
      createRow={() => ({ id: Date.now(), dept: '', name: '', qty: 0 })}
      multiRangeSelection={q.get('multi') !== '0'}
      excelShortcuts={q.get('excel') === '1' ? true : undefined}
      newRow={q.get('newRow') === '1'}
      height={500}
    />
  )
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
