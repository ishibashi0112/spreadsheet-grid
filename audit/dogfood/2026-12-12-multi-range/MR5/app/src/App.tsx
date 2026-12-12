// シフトの割り当て表。?page=shift|month / ?mode=store|signal / ?bar=custom / ?multi=0 / ?theme=dark
import { createSignal, createStore, reconcile, Show, onSettled } from 'solid-js'
import {
  SpreadsheetGrid,
  type GridSelection,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid-solid'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
import { createMonth, newShift, type MonthRow, type Shift } from './data'
import { fetchShifts, saveShifts } from './fakeServer'
import { monthColumns, monthGroups, shiftColumns } from './columns'
import { LiteBoard } from './LiteBoard'

const params = new URLSearchParams(location.search)
const mode = params.get('mode') === 'store' ? 'store' : 'signal'
const multi = params.get('multi') !== '0'
const customBar = params.get('bar') === 'custom'
const theme = (params.get('theme') ?? 'light') as 'light' | 'dark'

type Change = { id: string; key: string; from: unknown; to: unknown }
type ChangeLog = { grid: string; changed: Change[]; added: string[]; removed: string[] }
declare global {
  interface Window {
    __shift?: SpreadsheetGridHandle<Shift>
    __month?: SpreadsheetGridHandle<MonthRow>
    __changes: ChangeLog[]
    __shiftRows: () => Shift[]
    __monthRows: () => MonthRow[]
    __setShowShift: (v: boolean) => void
    __prependShift: () => void
  }
}
window.__changes = []

// 前の行と新しい行を比べて、変わったセルを記録する(開発用)
function diffRows<T extends { id: string }>(grid: string, prev: readonly T[], next: readonly T[]) {
  const before = new Map(prev.map((r) => [r.id, r]))
  const nextIds = new Set(next.map((r) => r.id))
  const changed: Change[] = []
  const added: string[] = []
  for (const r of next) {
    const b = before.get(r.id)
    if (!b) {
      added.push(r.id)
      continue
    }
    if (b === r) continue
    for (const k of Object.keys(r) as (keyof T & string)[]) {
      if (b[k] !== r[k]) changed.push({ id: r.id, key: k, from: b[k], to: r[k] })
    }
  }
  const removed = prev.filter((r) => !nextIds.has(r.id)).map((r) => r.id)
  window.__changes.push({ grid, changed, added, removed })
}

const rangeLabel = (r: NonNullable<GridSelection>) =>
  r.type === 'cell'
    ? `R${r.range.start.row + 1}C${r.range.start.col + 1}:R${r.range.end.row + 1}C${r.range.end.col + 1}`
    : r.type === 'row'
      ? `行 ${r.startRow + 1}〜${r.endRow + 1}`
      : `列 ${r.startCol + 1}〜${r.endCol + 1}`

function ShiftBoard() {
  const [loading, setLoading] = createSignal(true)
  const [error, setError] = createSignal<string | null>(null)
  const [dirty, setDirty] = createSignal<Set<string>>(new Set())
  const [toast, setToast] = createSignal<string | null>(null)
  let grid!: SpreadsheetGridHandle<Shift>

  // 行は store か signal のどちらかで持つ
  const [sigRows, setSigRows] = createSignal<Shift[]>([])
  const [state, setState] = createStore<{ rows: Shift[] }>({ rows: [] })
  const rows = () => (mode === 'store' ? state.rows : sigRows())
  window.__shiftRows = () => [...rows()]
  // 外から先頭に行を足す(ほかの人の追加が届いた想定)
  window.__prependShift = () => {
    if (mode === 'store') setState((s) => { s.rows.unshift(newShift()) })
    else setSigRows((r) => [newShift(), ...r])
  }

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const fetched = await fetchShifts()
      if (mode === 'store') setState((s) => { s.rows = fetched })
      else setSigRows(fetched)
    } catch (e) {
      setError(String(e))
    } finally {
      setLoading(false)
    }
  }
  const onRowsChange = (next: Shift[]) => {
    diffRows('shift', rows(), next)
    const d = new Set(dirty())
    const before = new Map(rows().map((r) => [r.id, r]))
    for (const r of next) if (before.get(r.id) !== r) d.add(r.id)
    setDirty(d)
    if (mode === 'store') setState((s) => { reconcile(next, 'id')(s.rows) })
    else setSigRows(next)
  }

  const save = async () => {
    const ids = dirty()
    const target = rows().filter((r) => ids.has(r.id))
    try {
      await saveShifts(target.map((r) => ({ ...r })))
      setDirty(new Set<string>())
      setToast(`${target.length} 件を保存しました`)
    } catch (e) {
      setToast(`保存に失敗しました: ${String(e)}`)
    }
    setTimeout(() => setToast(null), 2500)
  }

  onSettled(() => {
    window.__shift = grid
    void load()
  })

  return (
    <>
      <div class="toolbar">
        <button type="button" onClick={save} disabled={dirty().size === 0}>
          保存({dirty().size} 件)
        </button>
        <button type="button" onClick={() => void load()}>
          読み直す
        </button>
        <button
          type="button"
          onClick={() =>
            grid.selectRanges([
              { type: 'col', startCol: 2, endCol: 2 },
              { type: 'col', startCol: 5, endCol: 5 },
            ])
          }
        >
          店舗と時間の列を選ぶ
        </button>
        <span class="status">
          行の持ち方: {mode} / {loading() ? '読み込み中…' : `${rows().length.toLocaleString()} 件`}
          {error() ? ` / エラー: ${error()}` : ''}
        </span>
      </div>
      <div class="grid-area">
        <SpreadsheetGrid
          ref={grid}
          rows={rows()}
          columns={shiftColumns}
          onRowsChange={onRowsChange}
          rowKeyGetter={(row) => row.id}
          createRow={newShift}
          height="100%"
          theme={theme}
          loading={loading()}
          multiRangeSelection={multi}
          fillHandle
          excelShortcuts
          enableContextMenu="standard"
          enableColumnFilter
          find={{ replace: true }}
          renderBottomBar={
            customBar
              ? (ctx) => (
                  <div class="my-bar" data-testid="my-bar">
                    <span>範囲 {ctx.selectionRanges?.length ?? 0} 個</span>
                    <span data-testid="my-bar-ranges">{(ctx.selectionRanges ?? []).map(rangeLabel).join(' / ')}</span>
                    <span>
                      合計 {ctx.selectionAggregates?.sum ?? '-'}(数値 {ctx.selectionAggregates?.numericCount ?? 0} 個)
                    </span>
                  </div>
                )
              : undefined
          }
        />
      </div>
      <Show when={toast()}>
        <div class="toast" role="status">
          {toast()}
        </div>
      </Show>
    </>
  )
}

function MonthBoard() {
  let grid!: SpreadsheetGridHandle<MonthRow>
  const [sigRows, setSigRows] = createSignal<MonthRow[]>(createMonth())
  const [state, setState] = createStore<{ rows: MonthRow[] }>({ rows: createMonth() })
  const rows = () => (mode === 'store' ? state.rows : sigRows())
  window.__monthRows = () => [...rows()]
  onSettled(() => {
    window.__month = grid
  })
  return (
    <div class="grid-area">
      <SpreadsheetGrid
        ref={grid}
        rows={rows()}
        columns={monthColumns}
        columnGroups={monthGroups}
        onRowsChange={(next) => {
          diffRows('month', rows() as MonthRow[], next)
          if (mode === 'store') setState((s) => { reconcile(next, 'id')(s.rows) })
          else setSigRows(next)
        }}
        rowKeyGetter={(row) => row.id}
        height="100%"
        theme={theme}
        multiRangeSelection={multi}
        fillHandle
        excelShortcuts
        enableContextMenu="standard"
      />
    </div>
  )
}

export function App() {
  const [page, setPage] = createSignal(params.get('page') === 'month' ? 'month' : 'shift')
  const [showShift, setShowShift] = createSignal(true)
  window.__setShowShift = setShowShift
  return (
    <div class="app" data-theme={theme}>
      <header class="toolbar tabs">
        <h1>シフトの割り当て表</h1>
        <button type="button" aria-pressed={page() === 'shift' ? 'true' : 'false'} onClick={() => setPage('shift')}>
          シフト一覧
        </button>
        <button type="button" aria-pressed={page() === 'month' ? 'true' : 'false'} onClick={() => setPage('month')}>
          月の割り当て
        </button>
        <label>
          <input type="checkbox" checked={showShift()} onChange={(e) => setShowShift(e.currentTarget.checked)} />
          表を出す
        </label>
      </header>
      <Show when={params.get('page') === 'lite' || params.get('page') === 'lite2'}>
        <LiteBoard withFeature={params.get('page') === 'lite2'} />
      </Show>
      <Show when={showShift() && !params.get('page')?.startsWith('lite')}>
        <Show when={page() === 'shift'} fallback={<MonthBoard />}>
          <ShiftBoard />
        </Show>
      </Show>
    </div>
  )
}
