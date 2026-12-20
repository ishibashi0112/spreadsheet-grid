// 部品の在庫の表。AI エージェントの道具の 2.2.0 の新しい 3 つ(set_notes / add_rows / delete_rows)と
// ハンドルの getCellNotes / setCellNotes / insertRows / deleteRows / getCapabilities を Solid 版で点検する。
//   ?store=reconcile … 行を createStore で持ち、onRowsChange で reconcile(next, 'id') で戻す
//   ?store=set       … 行を createStore で持ち、onRowsChange で s.rows = next と書く(IMMUTABLE_UPDATE_IN_STORE が出るはず)
//   (どちらも無ければ signal で持つ)
//   ?group=1    … 分類の列で行のグループにまとめる(add_rows は使えず、delete_rows は使えるはず)
//   ?tree=1     … ツリーデータ(add_rows も delete_rows も使えないはず)
//   ?noconfirm=1 … 道具の confirm を外す
//   ?readonly=1 … readOnly で始める
//   ?nocreate=1 … createRow を渡さない(insertRows が使えないはず)
//   ?nonotes=1  … onCellNotesChange を渡さない(メモは見るだけ)
//   ?max=3      … addRows / deleteRows / editNotes の上限を 3 にする
import { createSignal, createStore, For, onSettled, reconcile, Show, snapshot } from 'solid-js'
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridCellNote,
  type GridCellNoteChange,
  type GridChangesSummary,
  type GridColumn,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid-solid'
import {
  createGridAgentTools,
  registerGridAgentTools,
  type GridAgentConfirmRequest,
  type GridAgentToolCall,
} from '@ishibashi0112/spreadsheet-grid-solid/ai'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
import { CATEGORIES, SUPPLIERS, createPart, createParts, createdCount, type Part } from './data'

const params = new URLSearchParams(location.search)
const STORE = params.get('store') // 'reconcile' | 'set' | null
const GROUP = params.has('group')
const TREE = params.has('tree')
const NO_CONFIRM = params.has('noconfirm')
const NO_CREATE = params.has('nocreate')
const NO_NOTES_CHANGE = params.has('nonotes')
const MAX = params.has('max') ? Number(params.get('max')) : undefined

const columns: GridColumn<Part>[] = [
  { key: 'code', title: '品番', width: 110, pinned: 'left', editable: true, filterType: 'text' },
  { key: 'name', title: '品名', width: 180, editable: true, filterType: 'text' },
  {
    key: 'category',
    title: '分類',
    width: 110,
    editable: true,
    editor: { type: 'select', options: CATEGORIES.map((value) => ({ value, label: value })) },
    filterType: 'set',
    rowGroup: GROUP ? true : undefined,
  },
  {
    key: 'qty',
    title: '在庫数',
    width: 90,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0, integer: true },
    filterType: 'number',
    aggFunc: GROUP ? 'sum' : undefined,
  },
  {
    key: 'unitPrice',
    title: '単価',
    width: 100,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0 },
    valueFormatter: numberFormatter({ maximumFractionDigits: 0 }),
    filterType: 'number',
  },
  { key: 'location', title: '棚', width: 80, editable: true, filterType: 'text' },
  {
    key: 'supplier',
    title: '仕入先',
    width: 120,
    editable: true,
    editor: { type: 'select', options: SUPPLIERS.map((value) => ({ value, label: value })) },
    filterType: 'set',
  },
  {
    key: 'cost',
    title: '仕入れ原価(社外秘)',
    width: 150,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0 },
    filterType: 'number',
  },
]

// 最初のメモ。1 つは見るだけ(readOnly)にする
const INITIAL_NOTES: GridCellNote[] = [
  { rowKey: 'P-0002', columnKey: 'name', text: '旧品番あり' },
  { rowKey: 'P-0003', columnKey: 'qty', text: '棚卸し待ち', readOnly: true },
  { rowKey: 'P-0005', columnKey: 'cost', text: '原価は見直し中(社外秘)' },
]

type PendingConfirm = { request: GridAgentConfirmRequest; resolve: (ok: boolean) => void }

const log: { type: string; value?: unknown; at: number }[] = []
const push = (type: string, value?: unknown) => {
  log.push({ type, value, at: Math.round(performance.now()) })
}

export function InventoryApp() {
  // 行の持ち方は 2 通り(signal か store)
  const [rowsSignal, setRowsSignal] = createSignal<Part[]>(createParts())
  const [state, setState] = createStore<{ rows: Part[] }>({ rows: createParts() })
  const rows = () => (STORE ? state.rows : rowsSignal())
  const applyNext = (next: Part[]) => {
    if (STORE === 'reconcile') {
      setState((s) => {
        reconcile(next, 'id')(s.rows)
      })
    } else if (STORE === 'set') {
      setState((s) => {
        s.rows = next
      })
    } else {
      setRowsSignal(next)
    }
  }

  const [notes, setNotes] = createSignal<GridCellNote[]>(INITIAL_NOTES)
  const [changes, setChanges] = createSignal<GridChangesSummary>({ rowCount: 0, cellCount: 0 })
  const [readOnly, setReadOnly] = createSignal(params.has('readonly'))
  const [pending, setPending] = createSignal<PendingConfirm | null>(null)
  const [calls, setCalls] = createSignal<GridAgentToolCall[]>([])
  // 点検の driver が confirm の答えを決める('dialog' = 画面のダイアログで人が答える)
  const confirmPolicy: { value: 'dialog' | 'yes' | 'no' } = { value: 'dialog' }

  let grid!: SpreadsheetGridHandle<Part>

  const confirm = (request: GridAgentConfirmRequest) =>
    new Promise<boolean>((resolve) => {
      push('confirm:open', {
        tool: request.tool,
        summary: request.summary,
        edits: request.edits,
        rowKeys: request.rowKeys,
        rows: request.rows,
        notes: request.notes,
        createdCount: createdCount(),
      })
      const done = (ok: boolean) => {
        setPending(null)
        push('confirm:answer', ok)
        resolve(ok)
      }
      request.signal?.addEventListener('abort', () => done(false))
      if (confirmPolicy.value === 'yes') return done(true)
      if (confirmPolicy.value === 'no') return done(false)
      setPending({ request, resolve: done })
    })

  const limit = MAX !== undefined ? { maxRows: MAX } : true
  const agentTools = createGridAgentTools<Part>({
    grid: () => grid,
    columns,
    name: 'parts',
    description: '部品の在庫の表。在庫数は個、単価は円・税抜',
    columnHints: { qty: '個', unitPrice: '円・税抜', cost: false },
    readRows: true,
    editCells: true,
    editNotes: MAX !== undefined ? { maxNotes: MAX } : true,
    addRows: limit,
    deleteRows: limit,
    confirm: NO_CONFIRM ? undefined : confirm,
    onToolCall: (call) => setCalls((prev) => [call, ...prev].slice(0, 20)),
  })

  // ブラウザのエージェント(WebMCP)へ登録する(Solid 2.0 の手引きどおり onSettled で登録し、返す関数で外す)
  onSettled(() => {
    const controller = new AbortController()
    void registerGridAgentTools(agentTools, { signal: controller.signal }).then((ok) => push('webmcp', ok))
    return () => controller.abort()
  })

  // 点検用に外から触れるようにする(Playwright から)
  ;(window as any).agentTools = agentTools
  ;(window as any).grid = undefined
  ;(window as any).__app = {
    grid: () => grid,
    rows: () => snapshot(rows()),
    rowCount: () => rows().length,
    notes: () => notes(),
    setNotes,
    setReadOnly,
    readOnly: () => readOnly(),
    createdCount,
    log,
    confirmPolicy,
    mode: { store: STORE, group: GROUP, tree: TREE, noConfirm: NO_CONFIRM, noCreate: NO_CREATE },
    pending: () => (pending() ? { summary: pending()!.request.summary, tool: pending()!.request.tool } : null),
    answer: (ok: boolean) => pending()?.resolve(ok),
  }

  return (
    <div class="app">
      <header class="toolbar">
        <h1>部品の在庫</h1>
        <span class="hint">
          {STORE ? `store(${STORE})` : 'signal'}
          {GROUP ? ' / 分類でグループ' : ''}
          {TREE ? ' / ツリー' : ''}
        </span>
        <button type="button" id="btn-undo" onClick={() => grid.undo()}>
          元に戻す
        </button>
        <button type="button" id="btn-save" onClick={() => grid.markChangesSaved()}>
          保存
        </button>
        <label>
          <input type="checkbox" id="chk-readonly" checked={readOnly()} onChange={(e) => setReadOnly(e.currentTarget.checked)} />
          読み取り専用
        </label>
        <span id="changes">
          未保存 {changes().rowCount} 行 / {changes().cellCount} セル(追加 {changes().addedCount ?? 0} / 削除{' '}
          {changes().removedCount ?? 0})
        </span>
        <span id="row-count">{rows().length} 行</span>
        <span id="note-count">メモ {notes().length} 個</span>
      </header>
      <div class="grid-area">
        <SpreadsheetGrid
          ref={(handle: SpreadsheetGridHandle<Part>) => {
            grid = handle
            ;(window as any).grid = handle
          }}
          rows={rows()}
          columns={columns}
          rowKeyGetter={(row) => row.id}
          onRowsChange={(next) => {
            push('rowsChange', { length: next.length })
            applyNext(next)
          }}
          createRow={NO_CREATE ? undefined : createPart}
          trackChanges={{ rows: true }}
          onChangesChange={(s) => {
            push('changes', s)
            setChanges(s)
          }}
          cellNotes={notes()}
          onCellNotesChange={
            NO_NOTES_CHANGE
              ? undefined
              : (next: GridCellNote[], change: GridCellNoteChange) => {
                  push('notesChange', { length: next.length, change })
                  setNotes(next)
                }
          }
          enableContextMenu="standard"
          enableColumnFilter
          enableSorting
          enableGlobalFilter
          treeData={TREE ? { getParentKey: (row) => row.parent, column: 'name', defaultOpenDepth: 1 } : undefined}
          readOnly={readOnly()}
          onActiveCellChange={(p) => push('activeCell', p ? { row: p.rowKey, col: p.columnKey } : null)}
          height="100%"
          theme="light"
        />
      </div>
      <Show when={pending()}>
        {(p) => (
          <div class="confirm" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
            <p id="confirm-title">AI が表を書き換えようとしています</p>
            <p id="confirm-summary">{p().request.summary}</p>
            <div>
              <button type="button" id="confirm-ok" onClick={() => p().resolve(true)}>
                書く
              </button>
              <button type="button" id="confirm-cancel" onClick={() => p().resolve(false)}>
                やめる
              </button>
            </div>
          </div>
        )}
      </Show>
      <ol class="calls">
        <For each={calls()}>{(call) => <li>{`${call.name} → ${call.output.ok ? 'ok' : 'NG'}`}</li>}</For>
      </ol>
    </div>
  )
}