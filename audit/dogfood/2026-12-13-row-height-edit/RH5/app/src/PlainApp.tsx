// 新しい props(getRowHeight / editMode / validateRow / wrapText)を書かない表。1.19.0 と比べるため
import { createSignal, createStore, onSettled, reconcile, Show, snapshot } from 'solid-js'
import { SpreadsheetGrid, numberFormatter, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid-solid'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
import { LOCATIONS, RESULTS, type Inspection } from './data'
import { fetchInspections } from './server'

const params = new URLSearchParams(location.search)
const rowsMode = params.get('rows') === 'store' ? 'store' : 'signal'
const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))
const columns: GridColumn<Inspection>[] = [
  { key: 'code', title: '設備番号', width: 110, pinned: 'left', editable: false, filterType: 'text' },
  { key: 'name', title: '設備名', width: 170, editable: true, filterType: 'text', validate: ({ value }) => String(value ?? '').trim() !== '' || '設備名は必須です' },
  { key: 'location', title: '場所', width: 100, editable: true, editor: { type: 'select', options: toOptions(LOCATIONS) }, filterType: 'set' },
  { key: 'date', title: '点検日', width: 120, editable: true, editor: { type: 'date' }, filterType: 'dateSet' },
  { key: 'result', title: '結果', width: 104, editable: true, editor: { type: 'select', options: toOptions(RESULTS) }, filterType: 'set', conditionalFormat: { chips: { 良: 'good', 要注意: 'warning', 不良: 'critical' } } },
  { key: 'value', title: '測定値', width: 100, align: 'right', editable: true, editor: { type: 'number', min: 0, max: 1000, step: 0.1 }, valueFormatter: numberFormatter({ maximumFractionDigits: 1 }), filterType: 'number' },
  { key: 'inspector', title: '点検者', width: 110, editable: true, filterType: 'text' },
  { key: 'note', title: '所見', width: 320, minWidth: 200, flex: 1, editable: true, editor: { type: 'text', multiline: true }, filterType: 'text' },
]

export function PlainApp() {
  let rows: () => Inspection[]
  let putRows: (next: Inspection[]) => void
  if (rowsMode === 'store') {
    const [state, setState] = createStore({ rows: [] as Inspection[] })
    rows = () => state.rows
    putRows = (next) => setState((s) => { reconcile(next, 'id')(s.rows) })
  } else {
    const [list, setList] = createSignal<Inspection[]>([])
    rows = list
    putRows = (next) => setList(next)
  }
  const [loaded, setLoaded] = createSignal(false)
  const [visible, setVisible] = createSignal(true)
  let grid!: SpreadsheetGridHandle<Inspection>
  const events: unknown[] = []
  onSettled(() => { void fetchInspections().then((d) => { putRows(d); setLoaded(true) }) })
  window.__rh5 = {
    mode: rowsMode, events, grid: () => grid, setVisible,
    rows: () => (rowsMode === 'store' ? snapshot(rows()) : rows()),
  }
  return (
    <div class="app">
      <header class="toolbar"><h1>点検記録(新しい props なし)</h1>
        <button type="button" data-testid="toggle-visible" onClick={() => setVisible((v) => !v)}>表の出し入れ</button>
        <input data-testid="outside-input" placeholder="表の外" />
      </header>
      <div class="grid-area">
        <Show when={loaded()} fallback={<p>読み込み中…</p>}>
          <Show when={visible()}>
            <SpreadsheetGrid ref={grid} rows={rows()} columns={columns} rowKeyGetter={(r) => r.id} height="100%"
              onRowsChange={(next) => { events.push({ type: 'rowsChange', len: next.length }); putRows(next) }}
              trackChanges find fillHandle enableContextMenu="standard" />
          </Show>
        </Show>
      </div>
    </div>
  )
}
