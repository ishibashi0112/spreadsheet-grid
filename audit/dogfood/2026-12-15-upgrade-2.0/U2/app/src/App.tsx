// 設備の点検記録。行は ?rows=store で createStore、既定は signal で持つ。
// U2 の点検で足したモード:
//   ?save=plain(既定。putRows → 保存、失敗で戻す)/ reject(onRowsChange で書かない)/ action(action + createOptimistic)/ actionstore(store を action の中で書く)
//   ?async=1(非同期の createMemo の行。&latest=1 で rows={latest(rows)})
//   ?features=1(trackChanges / fillHandle / enableContextMenu="standard")
//   ?legacy=1(excelShortcuts の 6 つを false / multiRangeSelection={false} / date の picker: 'native')
import { action, createMemo, createOptimistic, createSignal, createStore, isPending, latest, Loading, reconcile, refresh, Show } from 'solid-js'
import {
  type GridFilterState,
  type GridState,
  type SpreadsheetGridHandle,
  type GridPrintResult,
  type GridContextMenuParams,
} from '@ishibashi0112/spreadsheet-grid-solid'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
import { columns as initialColumns, legacyColumns } from './columns'
import type { GridColumn } from '@ishibashi0112/spreadsheet-grid-solid'
import type { Inspection } from './data'
import { fetchInspections, saveInspections } from './server'
import { GridFrame } from './GridFrame'

const params = new URLSearchParams(location.search)
const MODE = params.get('rows') === 'store' ? 'store' : 'signal'
const SAVE = (params.get('save') ?? 'plain') as 'plain' | 'reject' | 'action' | 'actionstore'
const ASYNC = params.get('async') === '1'
const LATEST = params.get('latest') === '1'
const FEATURES = params.get('features') === '1'
const LEGACY = params.get('legacy') === '1'
const STORAGE_KEY = 'af5-saved-state'
const PLAIN = params.get('plain') === '1'
const THEME = (params.get('theme') ?? 'light') as 'light' | 'dark' | 'auto'

type LogEntry = Record<string, unknown>
declare global {
  interface Window {
    __grid?: SpreadsheetGridHandle<Inspection>
    __log: {
      filters: GridFilterState[]
      state: GridState[]
      saves: number
      saveErrors: string[]
      prints: GridPrintResult[]
      events: LogEntry[]
    }
    __rows: () => Inspection[]
    __setRows?: (rows: Inspection[]) => void
    __setColumns?: (columns: GridColumn<Inspection>[]) => void
    __columns?: () => GridColumn<Inspection>[]
    __setQuery?: (q: string) => void
    __actionEdit?: () => void
  }
}
window.__log = { filters: [], state: [], saves: 0, saveErrors: [], prints: [], events: [] }
const logEvent = (type: string, data: LogEntry = {}) => {
  window.__log.events.push({ type, t: Math.round(performance.now()), ...data })
}

export function App() {
  // 行の入れ物(signal / store)
  const [rowsSignal, setRowsSignal] = createSignal<Inspection[]>([])
  const [state, setState] = createStore<{ rows: Inspection[] }>({ rows: [] })
  const syncRows = () => (MODE === 'store' ? state.rows : rowsSignal())
  const putRows = (next: Inspection[]) => {
    if (MODE === 'store') setState((s) => { reconcile(next, 'id')(s.rows) })
    else setRowsSignal(next)
  }

  // 非同期の行(?async=1)。場所で絞る問い合わせをサーバーへ
  const [query, setQuery] = createSignal('')
  window.__setQuery = setQuery
  const asyncRows = createMemo(async () => {
    const q = query()
    logEvent('fetch-start', { q })
    const list = await fetchInspections()
    logEvent('fetch-end', { q })
    return q ? list.filter((r) => r.location === q) : list
  })

  // action + createOptimistic(?save=action。Solid の公式の書き方: optimistic で見せ、action が終わったら元の値を書く)
  const [optimisticRows, setOptimisticRows] = createOptimistic<Inspection[]>(() => rowsSignal())

  const rows = (): Inspection[] => {
    if (ASYNC) return LATEST ? latest(asyncRows) : asyncRows()
    if (SAVE === 'action') return optimisticRows()
    return syncRows()
  }
  window.__rows = () => (ASYNC ? latest(asyncRows) : rows())
  window.__setRows = putRows

  const [columns, setColumns] = createSignal<GridColumn<Inspection>[]>(LEGACY ? legacyColumns : initialColumns)
  window.__setColumns = setColumns
  window.__columns = columns
  const [loaded, setLoaded] = createSignal(ASYNC)
  const [loadError, setLoadError] = createSignal('')
  const [message, setMessage] = createSignal('')
  const [visible, setVisible] = createSignal(true)
  const [filterText, setFilterText] = createSignal('')

  if (!ASYNC) {
    fetchInspections()
      .then((list) => {
        if (MODE === 'store') setState((s) => { s.rows = list })
        else setRowsSignal(list)
        setLoaded(true)
      })
      .catch((error: Error) => setLoadError(error.message))
  }

  let grid!: SpreadsheetGridHandle<Inspection>

  const changedOf = (next: Inspection[], before: Inspection[]) => {
    const byId = new Map(before.map((row) => [row.id, row]))
    return next.filter((row) => byId.get(row.id) !== row)
  }

  // 保存の action(?save=action): optimistic に書いて見せ、保存が終わったら元の signal を書く。失敗したら optimistic は戻る
  const saveWithAction = action(function* (next: Inspection[]) {
    const before = rowsSignal()
    const changed = changedOf(next, before)
    setOptimisticRows(next)
    logEvent('action-start', { changed: changed.map((r) => r.id) })
    try {
      yield saveInspections(changed)
      setRowsSignal(next)
      window.__log.saves += 1
      setMessage(`${changed.length} 件を保存しました`)
      logEvent('action-done')
    } catch (error) {
      window.__log.saveErrors.push((error as Error).message)
      setMessage(`${(error as Error).message}。変更を元に戻しました`)
      logEvent('action-failed')
    }
  })

  // store を action の中で書く(?save=actionstore)
  const saveStoreInAction = action(function* (next: Inspection[]) {
    const before = state.rows
    const changed = changedOf(next, before)
    setState((s) => { reconcile(next, 'id')(s.rows) })
    logEvent('actionstore-written', { changed: changed.map((r) => r.id) })
    yield saveInspections(changed)
    window.__log.saves += 1
    logEvent('actionstore-done')
  })

  // 非同期の行の保存(?async=1): 保存して取り直す
  const saveAsync = action(function* (next: Inspection[]) {
    const before = latest(asyncRows)
    const changed = changedOf(next, before)
    logEvent('async-save-start', { changed: changed.map((r) => r.id) })
    yield saveInspections(changed)
    window.__log.saves += 1
    refresh(asyncRows)
    logEvent('async-save-done')
  })

  // ボタンから 1 行の項目を action の中で書いて保存(store / signal)
  const markFirstDone = action(function* () {
    const first = MODE === 'store' ? state.rows[0] : rowsSignal()[0]
    if (!first) return
    logEvent('button-action-start')
    if (MODE === 'store') {
      setState((s) => { s.rows[0].note = '点検済み(ボタン)' })
    } else {
      setRowsSignal((prev) => prev.map((r, i) => (i === 0 ? { ...r, note: '点検済み(ボタン)' } : r)))
    }
    yield saveInspections([{ ...first, note: '点検済み(ボタン)' }]).catch(() => undefined)
    logEvent('button-action-done')
  })
  window.__actionEdit = () => { void markFirstDone() }

  // 編集を受けて保存する。失敗したら元に戻す
  const onRowsChange = (next: Inspection[]) => {
    logEvent('onRowsChange', { len: next.length })
    if (SAVE === 'reject') return
    if (ASYNC) { void saveAsync(next).catch((e: Error) => { window.__log.saveErrors.push(e.message); logEvent('async-save-failed') }); return }
    if (SAVE === 'action') { void saveWithAction(next); return }
    if (SAVE === 'actionstore') { void saveStoreInAction(next).catch((e: Error) => { window.__log.saveErrors.push(e.message); logEvent('actionstore-failed') }); return }
    const before = syncRows()
    const changed = changedOf(next, before)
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
        putRows(syncRows().map((row) => (changed.some((c) => c.id === row.id) ? (byId.get(row.id) ?? row) : row)))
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

  const MR = params.get('mr') === '1'
  const XK = params.get('xk') === '1'
  const legacyProps = MR || XK
    ? { ...(MR ? { multiRangeSelection: true } : {}), ...(XK ? { excelShortcuts: true } : {}) }
    : LEGACY
    ? {
        excelShortcuts: { fillDown: false, fillRight: false, fillSelection: false, today: false, selectRow: false, selectColumn: false },
        multiRangeSelection: false,
      }
    : {}

  const logMenu = (p: GridContextMenuParams<Inspection>) => {
    logEvent('contextMenuOpen', {
      target: p.target.type === 'cell' ? { type: 'cell', row: p.target.rowIndex, col: p.target.colIndex } : { type: 'rowHeader', row: p.target.rowIndex },
      isTargetSelected: p.isTargetSelected,
      selection: p.selection ? JSON.parse(JSON.stringify(p.selection)) : null,
      activeCell: p.activeCell,
      ranges: (p.selectionRanges ?? []).length,
      defaultItems: (p.defaultItems ?? []).length,
      revertItems: (p.revertItems ?? []).length,
    })
  }

  const grid0 = () => (
    <GridFrame<Inspection>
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
      loading={ASYNC ? isPending(() => asyncRows()) : undefined}
      trackChanges={FEATURES}
      fillHandle={FEATURES}
      enableContextMenu={FEATURES ? 'standard' : undefined}
      onContextMenuOpen={logMenu}
      onChangesChange={(c) => logEvent('changes', { rowCount: c.rowCount, cellCount: c.cellCount })}
      onActiveCellChange={(cell) => logEvent('activeCell', { cell: cell ? { row: cell.rowIndex, col: cell.colIndex, key: cell.columnKey } : null })}
      onCellClick={(p) => logEvent('cellClick', { row: p.rowIndex, col: p.colIndex, ctrl: p.event.ctrlKey, meta: p.event.metaKey })}
      onFiltersChange={(filters) => { window.__log.filters.push(filters) }}
      onStateChange={(s) => { window.__log.state.push(s) }}
      {...legacyProps}
    />
  )

  return (
    <div class="app">
      <header class="toolbar">
        <h1>設備の点検記録</h1>
        <span class="mode">行: {ASYNC ? (LATEST ? 'async+latest' : 'async') : MODE} / 保存: {SAVE}</span>
        <button type="button" data-test="open-af" onClick={() => grid.openAdvancedFilter()}>詳細フィルター</button>
        <button type="button" data-test="sample" onClick={sampleFilter}>例を入れる</button>
        <button type="button" data-test="print" onClick={() => doPrint()}>印刷</button>
        <button type="button" data-test="print-selection" onClick={() => doPrint({ scope: 'selection', orientation: 'landscape' })}>選んだ範囲を印刷</button>
        <button type="button" data-test="save" onClick={saveState}>絞り込みを保存</button>
        <button type="button" data-test="restore" onClick={restoreState}>保存した絞り込み</button>
        <button type="button" data-test="toggle" onClick={() => setVisible((v) => !v)}>{visible() ? '表を隠す' : '表を出す'}</button>
        <button type="button" data-test="action-edit" onClick={() => void markFirstDone()}>1 行目を点検済みに(action)</button>
        <select data-test="query" onChange={(e) => setQuery(e.currentTarget.value)}>
          <option value="">すべての場所</option>
          <option value="第1工場">第1工場</option>
          <option value="倉庫A">倉庫A</option>
        </select>
        <input data-test="outside" placeholder="メモ(表の外の入力欄)" value={filterText()} onInput={(e) => setFilterText(e.currentTarget.value)} />
      </header>
      <p class="message" data-test="message" role="status">{loadError() || message()}</p>
      <div class="grid-area">
        <Show when={loaded()} fallback={<p>読み込み中…</p>}>
          <Show when={visible()} fallback={<p>表を隠しています</p>}>
            {ASYNC ? <Loading fallback={<p data-test="async-fallback">非同期の行を読み込み中…</p>}>{grid0()}</Loading> : grid0()}
          </Show>
        </Show>
      </div>
    </div>
  )
}