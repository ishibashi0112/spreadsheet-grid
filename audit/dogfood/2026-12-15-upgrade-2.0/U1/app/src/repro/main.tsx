// 最小の再現: 通知の順番(やり直す・範囲の外の右クリック)
import { StrictMode, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid'
import '@ishibashi0112/spreadsheet-grid/style.css'

type Row = { id: string; name: string; qty: number }
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 140, editable: true },
  { key: 'qty', title: '数', width: 100, editable: true, editor: { type: 'number' } },
]
const w = window as unknown as { __log: unknown[]; __grid: SpreadsheetGridHandle<Row> | null }
w.__log = []
const log = (type: string, payload: unknown) => w.__log.push({ type, payload: JSON.parse(JSON.stringify(payload ?? null)) })

function App() {
  const [rows, setRows] = useState<Row[]>(() => Array.from({ length: 20 }, (_, i) => ({ id: `r${i}`, name: `name${i}`, qty: i })))
  const rowsRef = useRef(rows)
  rowsRef.current = rows
  return (
    <div style={{ height: 500 }}>
      <SpreadsheetGrid
        ref={(h) => {
          w.__grid = h
        }}
        rows={rows}
        columns={columns}
        rowKeyGetter={(r) => r.id}
        height={480}
        onRowsChange={(next) => {
          log('onRowsChange', next.filter((r, i) => r !== rows[i]).map((r) => ({ id: r.id, name: r.name })))
          setRows(next)
        }}
        onActiveCellChange={(c) => {
          // アプリの state と、通知の value / row を比べる
          const appRow = c ? rowsRef.current.find((r) => r.id === c.rowKey) : null
          log('onActiveCellChange', c ? { rowKey: c.rowKey, columnKey: c.columnKey, value: c.value, rowName: (c.row as Row).name, appValue: appRow ? appRow[c.columnKey as keyof Row] : null } : null)
        }}
        enableContextMenu
        getContextMenuItems={(p) => {
          log('getContextMenuItems', { target: p.target.rowKey, activeCell: p.activeCell, sel: p.selection })
          return [{ label: 'x', onSelect: () => {} }]
        }}
        onContextMenuOpen={() => log('onContextMenuOpen', null)}
        onUndoRedoStateChange={(s) => log('onUndoRedoStateChange', s)}
      />
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
