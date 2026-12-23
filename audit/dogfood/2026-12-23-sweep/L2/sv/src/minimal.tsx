// 大きさを測るための素の表(後から読む機能を使わない)。
import { createSignal } from 'solid-js'
import { render } from '@solidjs/web'
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid-solid/lazy'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
import { createItems, type Item } from './data'
import './index.css'

const columns: GridColumn<Item>[] = [
  { key: 'code', title: '品番', width: 100 },
  { key: 'name', title: '品名', width: 180, editable: true, filterType: 'text' },
  { key: 'qty', title: '在庫数', width: 120, editable: true, editor: { type: 'number' }, filterType: 'number' },
]

function Minimal() {
  const [rows, setRows] = createSignal(createItems(1000))
  return (
    <div class="grid-area" style={{ height: '100vh' }}>
      <SpreadsheetGrid rows={rows()} columns={columns} onRowsChange={setRows} rowKeyGetter={(r) => r.id} height="100%" />
    </div>
  )
}

render(() => <Minimal />, document.getElementById('root')!)