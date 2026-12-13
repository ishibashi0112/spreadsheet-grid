// 最小再現 2: 列のキーが行の項目と同じで getValue で別の形を見せる読み取り専用の列(入れ子のオブジェクトの名前)。
// 行単位の編集で、ほかの欄へ Delete / 貼り付け(エディタを閉じた状態)して保存すると、その列の項目が getValue の値で上書きされる。
import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid'
import '@ishibashi0112/spreadsheet-grid/style.css'

type Customer = { id: number; name: string }
type Row = { id: number; customer: Customer; qty: number | null; status: 'open' | 'closed' }
const columns: GridColumn<Row>[] = [
  { key: 'customer', title: '顧客', width: 140, editable: false, getValue: (r) => r.customer.name },
  { key: 'qty', title: '数量', width: 100, editor: { type: 'number' } },
  // 行の項目 status をそのまま見せるが、数量が空なら「未入力」と見せる読み取り専用の列
  { key: 'status', title: '状態', width: 100, editable: false, getValue: (r) => (r.qty === null ? '未入力' : r.status) },
]
declare global { interface Window { __calls: Row[][] } }
window.__calls = []
function App() {
  const [rows, setRows] = useState<Row[]>([
    { id: 1, customer: { id: 7, name: '東和商事' }, qty: 2, status: 'open' },
    { id: 2, customer: { id: 8, name: '北斗工業' }, qty: 3, status: 'closed' },
  ])
  return (
    <SpreadsheetGrid
      rows={rows}
      columns={columns}
      rowKeyGetter={(r) => r.id}
      onRowsChange={(next) => { window.__calls.push(next); setRows(next) }}
      editMode={new URLSearchParams(location.search).get("mode") === "cell" ? "cell" : "row"}
      height={200}
    />
  )
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
