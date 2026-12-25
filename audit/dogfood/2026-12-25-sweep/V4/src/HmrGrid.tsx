import { useState } from 'react'
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid'
import '@ishibashi0112/spreadsheet-grid/style.css'
const cols: any = [{ key: 'id', title: 'ID', width: 80 }, { key: 'name', title: '名前', width: 160, editor: { type: 'text' } }]
export function HmrGrid() {
  const [rows, setRows] = useState<any[]>(() => Array.from({ length: 50 }, (_, i) => ({ id: 'a' + i, name: 'n' + i })))
  return <div><p id="v">MARK0</p><SpreadsheetGrid rows={rows} columns={cols} rowKeyGetter={(r: any) => r.id} onRowsChange={setRows as any} height={300} enableContextMenu="standard" /></div>
}