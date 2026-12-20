import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  SpreadsheetGrid,
  type GridColumn,
  type RowSelectionModel,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'
import {
  registerGridAgentTools,
  useGridAgentTools,
  type GridAgentConfirmRequest,
  type GridAgentToolCall,
  type GridAgentTools,
} from '@ishibashi0112/spreadsheet-grid/ai'
import { columnGroups, initialColumns } from './columns'
import { createOrders, type Order } from './data'

type PendingConfirm = { request: GridAgentConfirmRequest; resolve: (ok: boolean) => void }

type AppEvent = { type: string; detail: unknown }

type AppControls = {
  setAutoPage: (on: boolean) => void
  setUseGroups: (on: boolean) => void
  setHideRegion: (on: boolean) => void
  setConfirmOn: (on: boolean) => void
  editRowInState: (orderNo: number, patch: Partial<Order>) => void
}

declare global {
  interface Window {
    agentTools?: GridAgentTools
    grid?: SpreadsheetGridHandle<Order> | null
    app?: AppControls
    appEvents?: AppEvent[]
    toolLog?: GridAgentToolCall[]
    getRows?: () => Order[]
    getColumns?: () => GridColumn<Order>[]
  }
}

const pushEvent = (type: string, detail: unknown) => {
  const events = (window.appEvents ??= [])
  events.push({ type, detail })
}

const INITIAL_ROWS = createOrders(2000)

export function App() {
  const gridRef = useRef<SpreadsheetGridHandle<Order>>(null)
  const [rows, setRows] = useState<Order[]>(INITIAL_ROWS)
  const [columns, setColumns] = useState<GridColumn<Order>[]>(initialColumns)
  const [autoPage, setAutoPage] = useState(false)
  const [useGroups, setUseGroups] = useState(true)
  const [hideRegion, setHideRegion] = useState(false)
  const [confirmOn, setConfirmOn] = useState(true)
  const [pending, setPending] = useState<PendingConfirm | null>(null)
  const [log, setLog] = useState<GridAgentToolCall[]>([])

  const columnHints = useMemo<Record<string, string | false>>(
    () => ({
      secret: false,
      qty: '個',
      unitPrice: '円・税抜',
      amount: '円・数量 × 単価(計算列)',
      ...(hideRegion ? { region: false as const } : {}),
    }),
    [hideRegion],
  )

  const confirm = useCallback(
    (request: GridAgentConfirmRequest) =>
      new Promise<boolean>((resolve) => {
        setPending({ request, resolve })
        request.signal?.addEventListener('abort', () => {
          setPending(null)
          resolve(false)
        })
      }),
    [],
  )

  const onToolCall = useCallback((call: GridAgentToolCall) => {
    ;(window.toolLog ??= []).push(call)
    setLog((prev) => [call, ...prev].slice(0, 30))
  }, [])

  const agentTools = useGridAgentTools<Order>({
    grid: gridRef,
    columns,
    columnGroups: useGroups ? columnGroups : undefined,
    name: 'orders',
    description: '受注の一覧(1 行 = 1 件の受注)',
    columnHints,
    allowColumnLayout: true,
    allowRowSelection: true,
    readRows: true,
    readSelection: true,
    editCells: true,
    confirm: confirmOn ? confirm : undefined,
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
    window.getColumns = () => columns
  })

  useEffect(() => {
    window.app = {
      setAutoPage,
      setUseGroups,
      setHideRegion,
      setConfirmOn,
      editRowInState: (orderNo, patch) =>
        setRows((prev) => prev.map((row) => (row.orderNo === orderNo ? { ...row, ...patch } : row))),
    }
  }, [])

  const answer = (ok: boolean) => {
    if (!pending) return
    pending.resolve(ok)
    setPending(null)
  }

  return (
    <div className="app">
      <header className="toolbar">
        <h1>受注一覧</h1>
        <label>
          <input
            type="checkbox"
            data-testid="auto-page"
            checked={autoPage}
            onChange={(event) => setAutoPage(event.currentTarget.checked)}
          />
          行の数を高さに合わせる(autoPageSize)
        </label>
        <label>
          <input
            type="checkbox"
            data-testid="use-groups"
            checked={useGroups}
            onChange={(event) => setUseGroups(event.currentTarget.checked)}
          />
          列のグループ
        </label>
        <label>
          <input
            type="checkbox"
            data-testid="hide-region"
            checked={hideRegion}
            onChange={(event) => setHideRegion(event.currentTarget.checked)}
          />
          地域を AI に見せない
        </label>
        <label>
          <input
            type="checkbox"
            data-testid="confirm-on"
            checked={confirmOn}
            onChange={(event) => setConfirmOn(event.currentTarget.checked)}
          />
          書く前に確かめる
        </label>
      </header>
      <main className="layout">
        <section className="grid-wrap">
          <SpreadsheetGrid<Order>
            ref={gridRef}
            rows={rows}
            columns={columns}
            onRowsChange={(next) => {
              pushEvent('rowsChange', next.length)
              setRows(next)
            }}
            onColumnsChange={(next) => {
              pushEvent(
                'columnsChange',
                next.map((c) => `${c.key}${c.pinned ? `:${c.pinned}` : ''}`),
              )
              setColumns(next)
            }}
            rowKeyGetter={(row) => row.orderNo}
            filterConditions={2}
            enableAdvancedFilter
            pagination={autoPage ? { autoPageSize: true } : { pageSize: 50 }}
            onPageChange={(info) => pushEvent('pageChange', info)}
            columnGroups={useGroups ? columnGroups : undefined}
            onColumnGroupOpenChange={(params) => pushEvent('columnGroupOpenChange', params)}
            enableRowSelection
            rowSelectionMode="multiple"
            onRowSelectionChange={(model: RowSelectionModel) => pushEvent('rowSelectionChange', model)}
            trackChanges
            onChangesChange={(changes) => pushEvent('changesChange', changes)}
            onFiltersChange={(filters) => pushEvent('filtersChange', filters)}
            height={560}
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
            <p data-testid="confirm-summary">{pending.request.summary}</p>
            <p data-testid="confirm-count">
              {pending.request.edits.length} セル
              {pending.request.rowKeys ? ` / ${pending.request.rowKeys.length} 行` : ''}
            </p>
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