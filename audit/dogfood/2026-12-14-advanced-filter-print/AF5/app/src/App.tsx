// 設備の点検記録。行は ?rows=store で createStore、既定は signal で持つ。
import { createSignal, createStore, reconcile, Show } from 'solid-js'
import {
  SpreadsheetGrid,
  type GridFilterState,
  type GridState,
  type SpreadsheetGridHandle,
  type GridPrintResult,
} from '@ishibashi0112/spreadsheet-grid-solid'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
import { columns as initialColumns } from './columns'
import type { GridColumn } from '@ishibashi0112/spreadsheet-grid-solid'
import type { Inspection } from './data'
import { fetchInspections, saveInspections } from './server'

const params = new URLSearchParams(location.search)
const MODE = params.get('rows') === 'store' ? 'store' : 'signal'
const STORAGE_KEY = 'af5-saved-state'
const PLAIN = params.get('plain') === '1'
const THEME = (params.get('theme') ?? 'light') as 'light' | 'dark' | 'auto'

declare global {
  interface Window {
    __grid?: SpreadsheetGridHandle<Inspection>
    __log: { filters: GridFilterState[]; state: GridState[]; saves: number; saveErrors: string[]; prints: GridPrintResult[] }
    __rows: () => Inspection[]
    __setRows?: (rows: Inspection[]) => void
    __setColumns?: (columns: GridColumn<Inspection>[]) => void
    __columns?: () => GridColumn<Inspection>[]
  }
}
window.__log = { filters: [], state: [], saves: 0, saveErrors: [], prints: [] }

export function App() {
  // 行の入れ物(signal / store)
  const [rowsSignal, setRowsSignal] = createSignal<Inspection[]>([])
  const [state, setState] = createStore<{ rows: Inspection[] }>({ rows: [] })
  const rows = () => (MODE === 'store' ? state.rows : rowsSignal())
  const putRows = (next: Inspection[]) => {
    if (MODE === 'store') setState((s) => { reconcile(next, 'id')(s.rows) })
    else setRowsSignal(next)
  }
  window.__rows = rows
  window.__setRows = putRows

  const [columns, setColumns] = createSignal<GridColumn<Inspection>[]>(initialColumns)
  window.__setColumns = setColumns
  window.__columns = columns
  const [loaded, setLoaded] = createSignal(false)
  const [loadError, setLoadError] = createSignal('')
  const [message, setMessage] = createSignal('')
  const [visible, setVisible] = createSignal(true)
  const [filterText, setFilterText] = createSignal('')

  fetchInspections()
    .then((list) => {
      if (MODE === 'store') setState((s) => { s.rows = list })
      else setRowsSignal(list)
      setLoaded(true)
    })
    .catch((error: Error) => setLoadError(error.message))

  let grid!: SpreadsheetGridHandle<Inspection>

  // 編集を受けて保存する。失敗したら元に戻す
  const onRowsChange = (next: Inspection[]) => {
    const before = rows()
    const changed = next.filter((row, i) => row !== before[i])
    putRows(next)
    saveInspections(changed)
      .then(() => {
        window.__log.saves += 1
        setMessage(`${changed.length} 件を保存しました`)
      })
      .catch((error: Error) => {
        window.__log.saveErrors.push(error.message)
        setMessage(`${error.message}。変更を元に戻しました`)
        const byId = new Map(before.map((row) => [row.id, row]))
        putRows(rows().map((row) => (changed.some((c) => c.id === row.id) ? (byId.get(row.id) ?? row) : row)))
      })
  }

  const doPrint = async (options?: Parameters<SpreadsheetGridHandle<Inspection>['print']>[0]) => {
    const result = await grid.print({ title: '設備の点検記録', ...options })
    window.__log.prints.push(result)
    if (result.status === 'tooMany') setMessage('行が多すぎます。絞り込んでから印刷してください')
    else setMessage(`印刷: ${result.status}(${result.rowCount} 行)`)
  }

  const saveState = () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(grid.getState()))
    setMessage('絞り込みを保存しました')
  }
  const restoreState = () => {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return setMessage('保存した絞り込みがありません')
    grid.applyState(JSON.parse(raw))
    setMessage('保存した絞り込みを戻しました')
  }
  const sampleFilter = () => {
    // 場所が第1工場 または 測定値が 80 以上
    grid.applyState({
      filters: {
        advancedFilter: {
          join: 'or',
          items: [
            { columnKey: 'location', filter: { kind: 'set', values: ['第1工場'] } },
            { columnKey: 'measured', filter: { kind: 'number', raw: '80 以上', parsed: { mode: 'comparison', operator: '>=', value: 80 } } },
          ],
        },
      },
    })
  }

  return (
    <div class="app">
      <header class="toolbar">
        <h1>設備の点検記録</h1>
        <span class="mode">行: {MODE === 'store' ? 'store' : 'signal'}</span>
        <button type="button" data-test="open-af" onClick={() => grid.openAdvancedFilter()}>詳細フィルター</button>
        <button type="button" data-test="sample" onClick={sampleFilter}>例を入れる</button>
        <button type="button" data-test="print" onClick={() => doPrint()}>印刷</button>
        <button type="button" data-test="print-selection" onClick={() => doPrint({ scope: 'selection', orientation: 'landscape' })}>選んだ範囲を印刷</button>
        <button type="button" data-test="save" onClick={saveState}>絞り込みを保存</button>
        <button type="button" data-test="restore" onClick={restoreState}>保存した絞り込み</button>
        <button type="button" data-test="toggle" onClick={() => setVisible((v) => !v)}>{visible() ? '表を隠す' : '表を出す'}</button>
        <input data-test="outside" placeholder="メモ(表の外の入力欄)" value={filterText()} onInput={(e) => setFilterText(e.currentTarget.value)} />
      </header>
      <p class="message" data-test="message" role="status">{loadError() || message()}</p>
      <div class="grid-area">
        <Show when={loaded()} fallback={<p>読み込み中…</p>}>
          <Show when={visible()} fallback={<p>表を隠しています</p>}>
            <SpreadsheetGrid
              ref={(handle) => { grid = handle; window.__grid = handle }}
              rows={rows()}
              columns={columns()}
              onColumnsChange={(next) => setColumns(next)}
              onRowsChange={onRowsChange}
              rowKeyGetter={(row) => row.id}
              height="100%"
              theme={THEME}
              enableAdvancedFilter={!PLAIN}
              showFilterChipBar
              printShortcut={!PLAIN}
              totalRow
              find
              onFiltersChange={(filters) => { window.__log.filters.push(filters) }}
              onStateChange={(s) => { window.__log.state.push(s) }}
            />
          </Show>
        </Show>
      </div>
    </div>
  )
}
