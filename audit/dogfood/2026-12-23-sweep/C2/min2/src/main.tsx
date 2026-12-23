import { render } from '@solidjs/web'
import { createSignal, createStore, reconcile, snapshot, flush } from 'solid-js'
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid-solid'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
type Row = { id: string; name: string; qty: number }
const q = new URLSearchParams(location.search)
const data: Row[] = Array.from({ length: 10 }, (_, i) => ({ id: `r${i}`, name: `品目 ${i}`, qty: i }))
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '品名', width: 160, editable: true },
  { key: 'qty', title: '数量', width: 100, editable: true, editor: { type: 'number' } },
]
const ff = (q.get('f') ?? '').split(',')
const extra = { ...(ff.includes('fill') ? { fillHandle: true } : {}), ...(ff.includes('page') ? { pagination: { pageSize: 5 } } : {}), ...(ff.includes('new') ? { newRow: true } : {}), ...(ff.includes('hf') ? { headerFilters: true } : {}) } as Record<string, unknown>
let grid!: SpreadsheetGridHandle<Row>
function App() {
  const [state, setState] = createStore<{ rows: Row[] }>({ rows: data })
  const [rows, setRows] = createSignal(data)
  const store = q.get('src') !== 'signal'
  Object.assign(window, { setRows, setState, flush, rows: () => (store ? snapshot(state.rows) : rows()) }); Object.defineProperty(window, 'grid', { get: () => grid })
  return <SpreadsheetGrid ref={grid} rows={store ? state.rows : rows()} onRowsChange={(next) => { if (q.has('assign')) setState((s) => { s.rows = next }); else if (store) setState((s) => { reconcile(next, 'id')(s.rows) }); else setRows(next) }}
    columns={columns} rowKeyGetter={(r) => r.id} height={420} trackChanges={{ rows: true }} {...extra} activeCellFollows={q.has('follow') ? 'row' : 'position'} cellNotes={[]} onCellNotesChange={() => {}} enableContextMenu="standard" createRow={() => ({ id: 'n' + Math.random(), name: '', qty: 0 })} />
}
render(() => <App />, document.getElementById('root')!)
