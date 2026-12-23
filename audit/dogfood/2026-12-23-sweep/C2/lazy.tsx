import { render } from '@solidjs/web'
import { createMemo, createSignal, Loading } from 'solid-js'
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid-solid/lazy'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
type Row = { id: string; name: string; qty: number }
const q = new URLSearchParams(location.search)
const data: Row[] = Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, name: `品目 ${i}`, qty: i }))
const pin = (q.get('pin') ?? 'left') as 'left' | 'right'
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '品名', width: 160, filterType: 'text', ...(q.has('nopin') ? {} : { pinned: pin }) },
  { key: 'qty', title: '数量', width: 100, filterType: 'number' },
]
const load = () => new Promise<Row[]>((r) => setTimeout(() => r(data), Number(q.get('ms') ?? 300)))
function App() {
  const src = q.get('src')
  const [other] = createSignal<string>(() => new Promise<string>((r) => setTimeout(() => r('題名'), 300)))
  const rows = src === 'memo' ? createMemo(load) : src === 'async' ? createSignal<Row[]>(load)[0] : createSignal(data)[0]
  return <Loading fallback={<p>読み込み中</p>}>
    {src === 'other' && <h3>{other()}</h3>}
    <SpreadsheetGrid rows={rows()} columns={columns} rowKeyGetter={(r) => r.id} height={300} headerFilters={!q.has('off')} />
  </Loading>
}
render(() => <App />, document.getElementById('root')!)
