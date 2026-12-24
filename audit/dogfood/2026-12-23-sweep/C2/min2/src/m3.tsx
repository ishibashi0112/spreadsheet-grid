import { render } from '@solidjs/web'
import { createSignal, flush } from 'solid-js'
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid-solid'
import { createGridAgentTools } from '@ishibashi0112/spreadsheet-grid-solid/ai'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
type Who = { id: number; name: string }
type Row = { id: string; name: string; owner: Who }
const people: Who[] = [{ id: 1, name: '佐藤' }, { id: 2, name: '鈴木' }]
const base: GridColumn<Row>[] = [
  { key: 'name', title: '品名', width: 160, editable: true },
  { key: 'owner', title: '担当', width: 140, editable: true, getValue: (r) => r.owner, valueFormatter: ({ value }) => (value as Who).name, parseClipboardValue: (t) => t,
    setValue: (r, v) => { const p = typeof v === 'string' ? people.find((x) => x.name === v) : (v as Who); return p ? { ...r, owner: p } : r } },
]
const q = new URLSearchParams(location.search)
function App() {
  let grid!: SpreadsheetGridHandle<Row>
  const [rows, setRows] = createSignal<Row[]>(Array.from({ length: 8 }, (_, i) => ({ id: `r${i}`, name: `品目${i}`, owner: people[i % 2]! })))
  const [cols, setCols] = createSignal(base)
  const [groups] = createSignal(undefined as never)
  const log: string[] = []
  const tools = q.has('ai') ? createGridAgentTools<Row>({ grid: () => grid, name: 'eq', ...{}, columns: base, get columnGroups() { return groups() }, readRows: true }) : undefined
  Object.assign(window, { log, setCols, tools, flush, rows, api: () => grid })
  return <SpreadsheetGrid ref={grid} rows={rows()} onRowsChange={(n) => { log.push(n.map((r, i) => (r === rows()[i] ? '=' : 'x')).join('') + (n === rows() ? ' 同じ配列' : ' 新しい配列')); setRows(n) }} columns={cols()} onColumnsChange={setCols} rowKeyGetter={(r) => r.id} height={400} onPasteSkipped={(e) => log.push('skip ' + JSON.stringify(e).slice(0, 120))} />
}
render(() => <App />, document.getElementById('root')!)
