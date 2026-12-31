// AA2 Work plan + orders (Solid 2.0, /lazy, English). Written from the docs site and the API reference only.
//   A tree with check boxes, a time editor, several people per task and unsaved marks, and a grouped list with the filter row.
import { createSignal, Show } from 'solid-js'
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid-solid/lazy'
import type { GridCellNote, GridColumn, SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid-solid'
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid-solid/locales/en'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'

type Task = { id: string; parent: string | null; name: string; hours: number | null; start: string; people: string[]; done: boolean }
type Order = { id: number; region: string; item: string; amount: number; rank: string }
const TEAMS = ['Survey', 'Design', 'Build', 'Test']
const PEOPLE = ['Ann', 'Ben', 'Chloe', 'Dan']
const tasks: Task[] = TEAMS.flatMap((team, t) => [
  { id: team, parent: null, name: team, hours: null, start: '09:00', people: [], done: t === 0 },
  ...Array.from({ length: 4 }, (_, i) => ({ id: `${team}-${i + 1}`, parent: team, name: `${team} step ${i + 1}`, hours: 2 + ((t * 3 + i * 5) % 9), start: `1${i}:30`, people: [PEOPLE[(t + i) % 4]!], done: i === 0 })),
])
const orders: Order[] = Array.from({ length: 120 }, (_, i) => ({ id: i + 1, region: ['East', 'West', 'North'][i % 3]!, item: `Item ${String(i + 1).padStart(3, '0')}`, amount: ((i * 73) % 90) * 10, rank: ['A', 'B', 'C'][(i * 7) % 3]! }))

const taskColumns: GridColumn<Task>[] = [
  { key: 'name', title: 'Task', width: 220, editable: true, filterType: 'text' },
  { key: 'hours', title: 'Hours', width: 100, align: 'right', editable: true, editor: { type: 'number', min: 0 }, aggFunc: 'sum', filterType: 'number' },
  { key: 'start', title: 'Start', width: 110, editable: true, editor: { type: 'time', picker: 'list' } },
  { key: 'people', title: 'People', width: 180, editable: true, editor: { type: 'select', multiple: true, search: true, options: PEOPLE.map((value) => ({ value, label: value })) } },
  { key: 'done', title: 'Done', width: 90, editable: true, editor: { type: 'checkbox' } },
]
const orderColumns: GridColumn<Order>[] = [
  { key: 'region', title: 'Region', width: 120, rowGroup: true, filterType: 'set' },
  { key: 'item', title: 'Item', width: 160, filterType: 'text' },
  { key: 'amount', title: 'Amount', width: 130, align: 'right', filterType: 'number', aggFunc: 'sum', conditionalFormat: { dataBar: {} } },
  { key: 'rank', title: 'Rank', width: 110, filterType: 'select', conditionalFormat: { chips: { A: 'good', B: 'warning', C: 'critical' } } },
]

export function App() {
  const [rows, setRows] = createSignal(tasks)
  const [columns, setColumns] = createSignal(taskColumns)
  const [notes, setNotes] = createSignal<readonly GridCellNote[]>([])
  const [unsaved, setUnsaved] = createSignal(0)
  let grid: SpreadsheetGridHandle<Task> | undefined
  Object.assign(window, { rows, notes, columns })
  return (
    <main>
      <h1>Work plan</h1>
      <button type="button" onClick={() => grid?.markChangesSaved()}>Save</button>
      <p role="status"><Show when={unsaved() > 0} fallback="Everything is saved">{unsaved()} cells are not saved</Show></p>
      <SpreadsheetGrid
        ref={(handle) => (grid = handle)}
        ariaLabel="Work plan"
        localeText={localeTextEn}
        rows={rows()}
        onRowsChange={(next) => setRows(next)}
        columns={columns()}
        onColumnsChange={(next) => setColumns(next)}
        rowKeyGetter={(row) => row.id}
        treeData={{ getParentKey: (row) => row.parent, column: 'name' }}
        trackChanges
        onChangesChange={(changes) => setUnsaved(changes.cellCount)}
        cellNotes={notes()}
        onCellNotesChange={(next) => setNotes(next)}
        enableContextMenu="standard"
        enableRowSelection
        find
        height={380}
        theme="auto"
      />
      <h2>Orders</h2>
      <SpreadsheetGrid ariaLabel="Orders" localeText={localeTextEn} rows={orders} columns={orderColumns} rowKeyGetter={(row) => row.id} headerFilters={{ operators: true }} pagination={{ pageSize: 20 }} totalRow height={420} theme="auto" />
      <button type="button">Next</button>
    </main>
  )
}