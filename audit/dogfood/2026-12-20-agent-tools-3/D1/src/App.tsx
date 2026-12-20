import { useCallback, useEffect, useRef, useState } from 'react'
import {
  SpreadsheetGrid,
  type GridCellNote,
  type GridCellNoteChange,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'
import {
  registerGridAgentTools,
  useGridAgentTools,
  type GridAgentConfirmRequest,
  type GridAgentToolCall,
  type GridAgentTools,
} from '@ishibashi0112/spreadsheet-grid/ai'
import { columns } from './columns'
import { createLines, lineId, type PoLine } from './data'

type PendingConfirm = { request: GridAgentConfirmRequest; resolve: (ok: boolean) => void }

// 確かめ方: dialog = 自分の画面で聞く / yes・no = すぐ答える(台本用)/ off = confirm を渡さない
type ConfirmMode = 'dialog' | 'yes' | 'no' | 'off'

type AppEvent = { type: string; detail: unknown; at: number }

type AppControls = {
  setReadOnly: (on: boolean) => void
  setLoading: (on: boolean) => void
  setNotesWritable: (on: boolean) => void
  setConfirmMode: (mode: ConfirmMode) => void
  setPaginationOn: (on: boolean) => void
  setNotes: (notes: GridCellNote[]) => void
  editRowInState: (id: string, patch: Partial<PoLine>) => void
  removeRowInState: (id: string) => void
}

declare global {
  interface Window {
    agentTools?: GridAgentTools
    grid?: SpreadsheetGridHandle<PoLine> | null
    app?: AppControls
    appEvents?: AppEvent[]
    toolLog?: GridAgentToolCall[]
    confirmLog?: GridAgentConfirmRequest[]
    getRows?: () => PoLine[]
    getNotes?: () => GridCellNote[]
  }
}

const pushEvent = (type: string, detail: unknown) => {
  const events = (window.appEvents ??= [])
  events.push({ type, detail, at: Math.round(performance.now()) })
}

const INITIAL_ROWS = createLines(200)

// 最初のメモ(見るだけのメモ・AI に見せない列のメモを含む)
const INITIAL_NOTES: GridCellNote[] = [
  { rowKey: 'PO-0001', columnKey: 'item', text: '型番を確認中' },
  { rowKey: 'PO-0002', columnKey: 'remark', text: '経理の確認済み(変更不可)', readOnly: true },
  { rowKey: 'PO-0003', columnKey: 'internalCost', text: '原価は見積もりの値' },
  { rowKey: 'PO-0005', columnKey: 'qty', text: '分納の予定' },
]

export function App() {
  const gridRef = useRef<SpreadsheetGridHandle<PoLine>>(null)
  const nextIdHolder = useRef(INITIAL_ROWS.length + 1)
  const [rows, setRows] = useState<PoLine[]>(INITIAL_ROWS)
  const [notes, setNotes] = useState<GridCellNote[]>(INITIAL_NOTES)
  const [readOnly, setReadOnly] = useState(false)
  const [loading, setLoading] = useState(false)
  const [notesWritable, setNotesWritable] = useState(true)
  const [confirmMode, setConfirmMode] = useState<ConfirmMode>('dialog')
  const [paginationOn, setPaginationOn] = useState(true)
  const [pending, setPending] = useState<PendingConfirm | null>(null)
  const [log, setLog] = useState<GridAgentToolCall[]>([])

  const createRow = useCallback((): PoLine => {
    const id = lineId(nextIdHolder.current++)
    pushEvent('createRow', id)
    return {
      id,
      supplier: '',
      item: '',
      category: 'stationery',
      qty: 1,
      unitPrice: null,
      dueDate: '',
      status: 'draft',
      remark: '',
      internalCost: null,
    }
  }, [])

  const confirm = useCallback(
    (request: GridAgentConfirmRequest) => {
      ;(window.confirmLog ??= []).push(request)
      if (confirmMode === 'yes') return true
      if (confirmMode === 'no') return false
      return new Promise<boolean>((resolve) => {
        setPending({ request, resolve })
        request.signal?.addEventListener('abort', () => {
          setPending(null)
          resolve(false)
        })
      })
    },
    [confirmMode],
  )

  const onToolCall = useCallback((call: GridAgentToolCall) => {
    ;(window.toolLog ??= []).push(call)
    setLog((prev) => [call, ...prev].slice(0, 30))
  }, [])

  const agentTools = useGridAgentTools<PoLine>({
    grid: gridRef,
    columns,
    name: 'po',
    description: '発注の明細(1 行 = 1 つの品目の発注)',
    columnHints: {
      internalCost: false,
      qty: '個',
      unitPrice: '円・税抜',
      amount: '円・数量 × 単価(計算列)',
    },
    readRows: true,
    readSelection: true,
    editCells: true,
    editNotes: true,
    addRows: { maxRows: 5 },
    deleteRows: { maxRows: 5 },
    allowRowSelection: false,
    confirm: confirmMode === 'off' ? undefined : confirm,
    onToolCall,
  })

  useEffect(() => {
    window.agentTools = agentTools
    const controller = new AbortController()
    void registerGridAgentTools(agentTools, { signal: controller.signal }).then((ok) => pushEvent('register', ok))
    return () => controller.abort()
  }, [agentTools])

  useEffect(() => {
    window.grid = gridRef.current
    window.getRows = () => rows
    window.getNotes = () => notes
  })

  useEffect(() => {
    window.app = {
      setReadOnly,
      setLoading,
      setNotesWritable,
      setConfirmMode,
      setPaginationOn,
      setNotes,
      editRowInState: (id, patch) => setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row))),
      removeRowInState: (id) => setRows((prev) => prev.filter((row) => row.id !== id)),
    }
  }, [])

  const answer = (ok: boolean) => {
    if (!pending) return
    pending.resolve(ok)
    setPending(null)
  }

  const onNotesChange = (next: GridCellNote[], change: GridCellNoteChange) => {
    pushEvent('notesChange', { type: change.type, rowKey: change.rowKey, columnKey: change.columnKey, text: change.note?.text ?? null, previous: change.previous?.text ?? null, count: next.length })
    setNotes(next)
  }

  return (
    <div className="app">
      <header className="toolbar">
        <h1>発注の入力</h1>
        <button type="button" data-testid="toggle-readonly" aria-pressed={readOnly} onClick={() => setReadOnly((v) => !v)}>
          {readOnly ? '編集を許す' : '読み取り専用にする'}
        </button>
        <button type="button" data-testid="toggle-loading" aria-pressed={loading} onClick={() => setLoading((v) => !v)}>
          {loading ? '読み込みを終える' : '読み込み中にする'}
        </button>
        <label>
          <input
            type="checkbox"
            data-testid="notes-writable"
            checked={notesWritable}
            onChange={(event) => setNotesWritable(event.currentTarget.checked)}
          />
          メモを書ける
        </label>
        <label>
          <input
            type="checkbox"
            data-testid="pagination-on"
            checked={paginationOn}
            onChange={(event) => setPaginationOn(event.currentTarget.checked)}
          />
          ページ送り
        </label>
        <label>
          確かめ方
          <select
            data-testid="confirm-mode"
            value={confirmMode}
            onChange={(event) => setConfirmMode(event.currentTarget.value as ConfirmMode)}
          >
            <option value="dialog">画面で聞く</option>
            <option value="yes">いつも OK</option>
            <option value="no">いつも断る</option>
            <option value="off">聞かない</option>
          </select>
        </label>
        <span data-testid="row-count">{rows.length} 行・メモ {notes.length} 個</span>
      </header>
      <main className="layout">
        <section className="grid-wrap">
          <SpreadsheetGrid<PoLine>
            ref={gridRef}
            rows={rows}
            columns={columns}
            rowKeyGetter={(row) => row.id}
            onRowsChange={(next) => {
              pushEvent('rowsChange', next.length)
              setRows(next)
            }}
            createRow={createRow}
            trackChanges={{ rows: true }}
            onChangesChange={(changes) => pushEvent('changesChange', { rows: changes.rowCount, cells: changes.cellCount, added: changes.addedCount, removed: changes.removedCount })}
            cellNotes={notes}
            onCellNotesChange={notesWritable ? onNotesChange : undefined}
            enableContextMenu="standard"
            pagination={paginationOn ? { pageSize: 50 } : false}
            onPageChange={(info) => pushEvent('pageChange', info)}
            readOnly={readOnly}
            loading={loading}
            onActiveCellChange={(params) => pushEvent('activeCell', params ? { rowKey: params.rowKey, columnKey: params.columnKey } : null)}
            height={600}
          />
        </section>
        <aside className="log">
          <h2>道具の記録</h2>
          <ol>
            {log.map((call, index) => (
              <li key={index}>
                <code>{call.name}</code> {call.output.ok ? 'ok' : `NG: ${call.output.error}`}
              </li>
            ))}
          </ol>
        </aside>
      </main>
      {pending && (
        <div className="confirm-backdrop">
          <div className="confirm" role="alertdialog" aria-modal="false" aria-labelledby="confirm-title">
            <h2 id="confirm-title">AI の変更を確かめる</h2>
            <p data-testid="confirm-tool">{pending.request.tool}</p>
            <p data-testid="confirm-summary">{pending.request.summary}</p>
            {pending.request.rows && (
              <pre data-testid="confirm-rows">{JSON.stringify(pending.request.rows, null, 1)}</pre>
            )}
            {pending.request.notes && (
              <pre data-testid="confirm-notes">{JSON.stringify(pending.request.notes, null, 1)}</pre>
            )}
            <div className="confirm-buttons">
              <button type="button" data-testid="confirm-ok" onClick={() => answer(true)}>
                OK
              </button>
              <button type="button" data-testid="confirm-cancel" onClick={() => answer(false)}>
                キャンセル
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}