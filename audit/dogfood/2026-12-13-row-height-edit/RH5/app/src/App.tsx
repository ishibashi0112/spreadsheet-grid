// 設備の点検記録(20,000 行)。行は ?rows=store で createStore、既定は signal の配列で持つ。
import { createMemo, createSignal, createStore, onSettled, reconcile, Show, snapshot, For } from 'solid-js'
import {
  SpreadsheetGrid,
  type GridEditMode,
  type GridRowEditStopParams,
  type GridRowHeightContext,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid-solid'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
import { columns, getRowHeightCompact, getRowHeightNormal, validateRow } from './columns'
import type { Inspection } from './data'
import { fetchInspections, saveInspections, saveLog } from './server'

const params = new URLSearchParams(location.search)
const rowsMode = params.get('rows') === 'store' ? 'store' : 'signal'

type EventLog =
  | { type: 'rowsChange'; at: number; next: Inspection[] }
  | { type: 'start'; at: number; rowKey: unknown; rowIndex: number; row: Inspection }
  | { type: 'stop'; at: number; params: GridRowEditStopParams<Inspection> }

declare global {
  interface Window {
    __rh5: Record<string, unknown>
  }
}

export function App() {
  // --- 行の持ち方(store / signal) ---
  let rows: () => Inspection[]
  let putRows: (next: Inspection[]) => void
  let externalUpdate: (id: number, patch: Partial<Inspection>) => void
  if (rowsMode === 'store') {
    const [state, setState] = createStore({ rows: [] as Inspection[] })
    rows = () => state.rows
    putRows = (next) =>
      setState((s) => {
        reconcile(next, 'id')(s.rows)
      })
    externalUpdate = (id, patch) =>
      setState((s) => {
        const row = s.rows.find((r) => r.id === id)
        if (row) Object.assign(row, patch)
      })
  } else {
    const [list, setList] = createSignal<Inspection[]>([])
    rows = list
    putRows = (next) => setList(next)
    externalUpdate = (id, patch) => setList((current) => current.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }

  const [loaded, setLoaded] = createSignal(false)
  const [visible, setVisible] = createSignal(true)
  const [editMode, setEditMode] = createSignal<GridEditMode>(params.get('edit') === 'cell' ? 'cell' : 'row')
  const [compact, setCompact] = createSignal(params.get('height') === 'compact')
  const [toast, setToast] = createSignal<{ text: string; error?: boolean }>({ text: '' })
  const [log, setLog] = createSignal<string[]>([])
  const [saving, setSaving] = createSignal(false)

  // 行の外の値で高さを変える(ガイドの Solid の書き方)
  const getRowHeight = createMemo(() => (compact() ? getRowHeightCompact : getRowHeightNormal))
  // ?height=inside: 関数の中で signal を読む(関数は作り直さない)書き方
  const heightMode = params.get('height')
  const [expanded, setExpanded] = createSignal<ReadonlySet<number>>(new Set())
  const insideHeight = (row: Inspection) => (expanded().has(row.id) ? 120 : getRowHeightNormal(row))
  // ?height=ctx: 受け取った ctx を控える(固定行は 50px)
  const ctxLog: unknown[] = []
  const recordingHeight = (row: Inspection, ctx: GridRowHeightContext) => {
    ctxLog.push({ id: row.id, ...ctx })
    return ctx.pinned ? 50 : getRowHeightNormal(row)
  }
  const heightProp = () => (heightMode === 'inside' ? insideHeight : heightMode === 'ctx' ? recordingHeight : getRowHeight())
  const pinnedRows: Inspection[] | undefined = params.has('pinned')
    ? [{ id: -1, code: '目標', name: '基準値', location: '', date: '', result: '良', value: 50, inspector: '', note: '測定値の目安。この行は固定行です。' }]
    : undefined

  let grid!: SpreadsheetGridHandle<Inspection>
  let editing = false
  let latestRows: Inspection[] | undefined
  const events: EventLog[] = []

  const addLog = (line: string) => setLog((l) => [line, ...l].slice(0, 30))

  const handleRowsChange = (next: Inspection[]) => {
    latestRows = next
    events.push({ type: 'rowsChange', at: performance.now(), next })
    putRows(next)
  }

  onSettled(() => {
    void fetchInspections().then((data) => {
      putRows(data)
      setLoaded(true)
    })
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 's') {
        event.preventDefault()
        void sendToServer()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const sendToServer = async () => {
    if (!visible()) return
    // 編集中の行を先に保存する(ガイド「コードから保存する」)
    if (editing && !grid.stopRowEdit()) {
      setToast({ text: '直すところのある行があります', error: true })
      return
    }
    const changes = grid.getChanges()
    if (changes.rowCount === 0) {
      setToast({ text: '送る変更はありません' })
      return
    }
    setSaving(true)
    try {
      await saveInspections(changes.rows.map((c) => c.row))
      grid.markChangesSaved(changes)
      setToast({ text: `${changes.rowCount} 行をサーバーへ保存しました` })
    } catch (error) {
      setToast({ text: `保存できませんでした: ${(error as Error).message}`, error: true })
    } finally {
      setSaving(false)
    }
  }

  const onRowEditStop = (p: GridRowEditStopParams<Inspection>) => {
    editing = false
    events.push({ type: 'stop', at: performance.now(), params: p })
    addLog(`stop ${String(p.rowKey)} ${p.reason} changed=${p.changed}`)
    if (p.reason === 'save' && p.changed) setToast({ text: `${p.row.code} を保存しました(未送信)` })
    if (p.reason === 'cancel' && p.changed) setToast({ text: `${p.row.code} の直しを取り消しました` })
  }

  // Playwright から見るための口
  window.__rh5 = {
    setExpanded,
    ctxLog,
    externalRemove: (id: number) => putRows(rows().filter((r) => r.id !== id)),
    externalRename: (id: number, newId: number) => putRows(rows().map((r) => (r.id === id ? { ...r, id: newId } : r))),
    mode: rowsMode,
    events,
    saveLog,
    rows: () => (rowsMode === 'store' ? snapshot(rows()) : rows()),
    grid: () => grid,
    latestRows: () => latestRows,
    externalUpdate,
    setVisible,
    setCompact,
    setEditMode,
    isEditing: () => editing,
    expectH: (id: number) => {
      const list = rowsMode === 'store' ? snapshot(rows()) : rows()
      const row = list.find((r) => r.id === id)
      return row ? ((heightMode === "ctx" ? getRowHeightNormal(row) : heightProp()(row as Inspection, { rowIndex: -1, rowKey: id })) ?? 36) : null
    },
  }

  return (
    <div class="app">
      <header class="toolbar">
        <h1>設備の点検記録</h1>
        <span class="mode">行の持ち方: {rowsMode}</span>
        <button type="button" data-testid="send" disabled={saving()} onClick={() => void sendToServer()}>
          {saving() ? '送信中…' : 'サーバーへ送る (Ctrl+S)'}
        </button>
        <button type="button" data-testid="toggle-visible" onClick={() => setVisible((v) => !v)}>
          {visible() ? '表を隠す' : '表を出す'}
        </button>
        <button type="button" data-testid="toggle-compact" onClick={() => setCompact((v) => !v)}>
          {compact() ? '高さ: 詰める' : '高さ: 標準'}
        </button>
        <button
          type="button"
          data-testid="toggle-edit"
          onClick={() => setEditMode((m) => (m === 'row' ? 'cell' : 'row'))}
        >
          編集: {editMode() === 'row' ? '行ごと' : 'セルごと'}
        </button>
        <button type="button" data-testid="cancel-edit" onClick={() => grid.stopRowEdit({ cancel: true })}>
          編集をやめる
        </button>
        <input data-testid="outside-input" placeholder="メモ(表の外の入力欄)" />
      </header>
      <div class={toast().error ? 'toast error' : 'toast'} role="status">
        {toast().text}
      </div>
      <div class="grid-area">
        <Show when={loaded()} fallback={<p>読み込み中…</p>}>
          <Show when={visible()} fallback={<p>表は隠しています</p>}>
            <SpreadsheetGrid
              ref={grid}
              rows={rows()}
              columns={columns}
              onRowsChange={handleRowsChange}
              rowKeyGetter={(row) => row.id}
              height="100%"
              theme={params.get('theme') === 'dark' ? 'dark' : 'light'}
              editMode={editMode()}
              validateRow={validateRow}
              getRowHeight={heightProp()}
              trackChanges
              onRowEditStart={(p) => {
                editing = true
                events.push({ type: 'start', at: performance.now(), rowKey: p.rowKey, rowIndex: p.rowIndex, row: p.row })
                addLog(`start ${String(p.rowKey)} #${p.rowIndex}`)
              }}
              onRowEditStop={onRowEditStop}
              find
              pinnedTopRows={pinnedRows}
            />
          </Show>
        </Show>
      </div>
      <pre class="log" data-testid="log">
        <For each={log()}>{(line) => <div>{line}</div>}</For>
      </pre>
    </div>
  )
}
