// 最小再現: 行単位の編集で、計算列(editable: false・getValue だけ)を含む範囲を Delete して保存すると、行に計算列のプロパティが入る
import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid'
import '@ishibashi0112/spreadsheet-grid/style.css'

type Row = { id: number; code: string; qty: number | null; price: number | null; memo?: string }
const columns: GridColumn<Row>[] = [
  { key: 'code', title: '品番', width: 90, editable: false },
  { key: 'memo', title: 'メモ(読み取り専用)', width: 100, readOnly: true },
  { key: 'qty', title: '数量', width: 100, editor: { type: 'number' } },
  { key: 'price', title: '単価', width: 100, editor: { type: 'number' } },
  { key: 'total', title: '金額', width: 100, editable: false, getValue: (r) => (r.qty ?? 0) * (r.price ?? 0) },
]
declare global { interface Window { __rows: Row[]; __calls: Row[][] } }
window.__calls = []
function App() {
  const [rows, setRows] = useState<Row[]>([{ id: 1, code: 'A-1', memo: 'm1', qty: 2, price: 100 }, { id: 2, code: 'A-2', memo: 'm2', qty: 3, price: 50 }])
  window.__rows = rows
  return (
    <SpreadsheetGrid
      rows={rows}
      columns={columns}
      rowKeyGetter={(r) => r.id}
      onRowsChange={(next) => { window.__calls.push(next); setRows(next) }}
      editMode={new URLSearchParams(location.search).get('mode') === 'cell' ? 'cell' : 'row'}
      height={200}
    />
  )
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
