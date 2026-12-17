// P6 の最小再現(1.0 と 2.0 で同じファイル)。URL の ?ime=1&ah=1&checkbox=1 で props を切り替える
import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid'
import '@ishibashi0112/spreadsheet-grid/style.css'

const q = new URLSearchParams(location.search)
type Row = { id: number; name: string; qty: number | null; memo: string; ok: boolean; due: string | null }
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 140 },
  { key: 'qty', title: '数量', width: 100, align: 'right', editor: { type: 'number' } },
  { key: 'memo', title: 'メモ', width: 220, autoHeight: q.has('ah'), editor: { type: 'text', multiline: q.has('ml') } },
  { key: 'ok', title: '確認', width: 70, editor: { type: 'checkbox' } },
  { key: 'due', title: '期日', width: 130, editor: { type: 'date' } },
]
const log: unknown[] = ((window as any).__log = [])
function App() {
  const ref = useRef<SpreadsheetGridHandle<Row>>(null)
  const [rows, setRows] = useState<Row[]>(() =>
    Array.from({ length: Number(q.get('n') ?? 60) }, (_, i) => ({ id: i + 1, name: `item ${i + 1}`, qty: i * 10, memo: i % 3 === 0 ? 'line1\nline2' : 'memo', ok: i % 2 === 0, due: '2026-12-01' })),
  )
  useEffect(() => { (window as any).__app = { grid: ref.current, rows } })
  return (
    <div style={{ height: 500, padding: 8 }}>
      <SpreadsheetGrid
        ref={ref}
        rows={rows}
        columns={columns}
        onRowsChange={(n) => { log.push(['rows', n.length]); setRows(n) }}
        rowKeyGetter={(r) => r.id}
        height="100%"
        autoHeight={q.has('ah')}
        imeDirectInput={q.has('ime')}
        onActiveCellChange={(c) => log.push(['active', c?.rowKey, c?.columnKey])}
        onCellClick={(c) => log.push(['click', c.rowKey, c.columnKey])}
      />
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
