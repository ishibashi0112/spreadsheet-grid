import { render } from '@solidjs/web'
import { createMemo, createSignal, Loading } from 'solid-js'
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid-solid'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
type Row = { id: string; name: string; qty: number }
const q = new URLSearchParams(location.search)
const data: Row[] = Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, name: `品目 ${i}`, qty: i }))
const pin = (q.get('pin') ?? 'left') as 'left' | 'right'
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '品名', width: 160, filterType: 'text', ...(q.has('nopin') ? {} : { pinned: pin }) },
  { key: 'qty', title: '数量', width: 100, filterType: 'number' },
]
const f = (q.get('f') ?? '').split(',')
const extra = {
  ...(f.includes('pinrows') ? { pinnedTopRows: [{ id: 'p1', name: '上', qty: 1 }], pinnedBottomRows: [{ id: 'p2', name: '下', qty: 1 }] } : {}),
  ...(f.includes('page') ? { pagination: { pageSize: 10 } } : {}),
  ...(f.includes('fill') ? { fillHandle: true, onRowsChange: () => {} } : {}),
  ...(f.includes('total') ? { totalRow: true } : {}),
  ...(f.includes('new') ? { newRow: { createRow: () => ({ id: 'n', name: '', qty: 0 }) }, onRowsChange: () => {} } : {}),
  ...(f.includes('detail') ? { detailRow: { height: 60, render: () => <b>詳細</b> } } : {}),
  ...(f.includes('drag') ? { enableRowDrag: true, onRowsChange: () => {} } : {}),
  ...(f.includes('groups') ? { columnGroups: [{ key: 'g', title: 'G', columnKeys: ['name'] }] } : {}),
  ...(f.includes('find') ? { find: { replace: true } } : {}),
  ...(f.includes('track') ? { trackChanges: { rows: true }, onRowsChange: () => {} } : {}),
  ...(f.includes('rowedit') ? { editMode: 'row', onRowsChange: () => {} } : {}),
  ...(f.includes('auto') ? { autoHeight: true } : {}),
} as Record<string, unknown>
const load = () => new Promise<Row[]>((r) => setTimeout(() => r(data), Number(q.get('ms') ?? 300)))
function App() {
  const src = q.get('src')
  const [other] = createSignal<string>(() => new Promise<string>((r) => setTimeout(() => r('題名'), 300)))
  const rows = src === 'memo' ? createMemo(load) : src === 'async' ? createSignal<Row[]>(load)[0] : createSignal(data)[0]
  return <Loading fallback={<p>読み込み中</p>}>
    {src === 'other' && <h3>{other()}</h3>}
    <SpreadsheetGrid rows={rows()} columns={columns} rowKeyGetter={(r) => r.id} height={300} headerFilters={!q.has('off')} {...extra} />
  </Loading>
}
render(() => <App />, document.getElementById('root')!)
