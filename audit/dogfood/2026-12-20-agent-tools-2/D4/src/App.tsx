// D4: React 18.3 + serverSide(擬似サーバー 10 万行)+ AI エージェントの道具(/ai の useGridAgentTools)。
//   index.html は /lazy の入口、full.html は全部入りの入口で、同じ App を描く(同じ道具の呼び出しの結果を比べるため)。
//   AI の代わりに Playwright が window.agentTools.execute(name, input) を呼ぶ。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  GridCapabilities,
  GridColumn,
  ServerSideDataSource,
  SpreadsheetGrid as FullSpreadsheetGrid,
  SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'
import { registerGridAgentTools, useGridAgentTools, type GridAgentToolCall, type GridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai'
import {
  CATEGORIES,
  STATUSES,
  TOTAL_ORDERS,
  fetchOrders,
  getServerOrder,
  queryServer,
  saveOrders,
  serverSettings,
  serverStats,
  type Order,
} from './fakeServer'

export type EntryKind = 'lazy' | 'full'

type LogEntry = { t: number; type: string; detail?: unknown }

type AppApi = {
  entry: EntryKind
  log: LogEntry[]
  toolCalls: GridAgentToolCall[]
  server: typeof serverSettings
  stats: typeof serverStats
  grid: () => SpreadsheetGridHandle<Order> | null
  capabilitiesAtAttach: GridCapabilities | null
  earlyCalls: { name: string; gridWasNull: boolean; output: unknown }[]
  setRefetch: (mode: 'skeleton' | 'keep') => void
  refetch: () => 'skeleton' | 'keep'
  serverOrder: (id: number) => Order | undefined
  queryServer: typeof queryServer
  rowSelectionEvents: unknown[]
  writeErrors: unknown[]
}

declare global {
  interface Window {
    __app: AppApi
    agentTools: GridAgentTools
  }
}

const log: LogEntry[] = []
const push = (type: string, detail?: unknown) => {
  log.push({ t: Math.round(performance.now()), type, detail })
}

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))
const yen = new Intl.NumberFormat('ja-JP')

const dataSource: ServerSideDataSource<Order> = {
  getRows: ({ startIndex, endIndex, query, signal }) => fetchOrders({ startIndex, endIndex, query, signal }),
  updateRows: async ({ updates }) => {
    await saveOrders(updates.map((update) => update.row))
  },
  initialRowCount: TOTAL_ORDERS,
}

const columns: GridColumn<Order>[] = [
  { key: 'code', title: '受注番号', width: 130, pinned: 'left', filterType: 'text', editable: false },
  { key: 'customer', title: '取引先', width: 140, filterType: 'text', editable: true },
  { key: 'category', title: 'カテゴリ', width: 110, filterType: 'set', filterOptions: toOptions(CATEGORIES) },
  {
    key: 'status',
    title: '状態',
    width: 120,
    editable: true,
    editor: { type: 'select', options: toOptions(STATUSES) },
    filterType: 'set',
    filterOptions: toOptions(STATUSES),
  },
  { key: 'qty', title: '数量', width: 90, align: 'right', editable: true, editor: { type: 'number', min: 0, integer: true }, filterType: 'number' },
  {
    key: 'price',
    title: '単価',
    width: 110,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0 },
    valueFormatter: ({ value }) => (typeof value === 'number' ? yen.format(value) : ''),
    filterType: 'number',
  },
  { key: 'cost', title: '原価', width: 100, align: 'right', filterType: 'number' },
  { key: 'orderedAt', title: '受注日', width: 110, filterType: 'dateSet', editor: { type: 'date' } },
  { key: 'memo', title: 'メモ', width: 140, filterType: 'text', editable: true },
]

const rowKeyGetter = (row: Order) => row.id

type Props = {
  entry: EntryKind
  Grid: typeof FullSpreadsheetGrid
}

export function App({ entry, Grid }: Props) {
  const params = new URLSearchParams(location.search)
  const [refetch, setRefetch] = useState<'skeleton' | 'keep'>(params.get('refetch') === 'keep' ? 'keep' : 'skeleton')
  const [, setTick] = useState(0)
  const gridRef = useRef<SpreadsheetGridHandle<Order> | null>(null)
  const toolCalls = useRef<GridAgentToolCall[]>([])
  const capsAtAttach = useRef<GridCapabilities | null>(null)

  // ハンドルが付いた・外れたを記録し、付いた直後の getCapabilities() を控える
  const setGridRef = useCallback((handle: SpreadsheetGridHandle<Order> | null) => {
    gridRef.current = handle
    if (handle) {
      const caps = handle.getCapabilities()
      capsAtAttach.current = caps
      push('handle:attach', caps)
      requestAnimationFrame(() => push('handle:caps+1frame', handle.getCapabilities()))
    } else {
      push('handle:detach')
    }
  }, [])

  const onToolCall = useCallback((call: GridAgentToolCall) => {
    toolCalls.current.push(call)
    push('tool', { name: call.name, ok: call.output.ok })
    setTick((n) => n + 1)
  }, [])

  const agentTools = useGridAgentTools<Order>({
    grid: gridRef,
    columns,
    name: 'orders',
    description: '受注の表(サーバーから読む 10 万行)',
    columnHints: { cost: false, qty: '個', price: '円(税抜)', orderedAt: 'YYYY-MM-DD' },
    allowRowSelection: true,
    readRows: true,
    readSelection: true,
    editCells: true,
    onToolCall,
  })

  const earlyCalls = useRef<AppApi['earlyCalls']>([])

  useEffect(() => {
    window.agentTools = agentTools
  }, [agentTools])

  // 表ができる前(/lazy は機能を読む前)に道具を呼んでみる
  useEffect(() => {
    const gridWasNull = gridRef.current === null
    void agentTools.execute('orders_get_view', {}).then((output) => {
      earlyCalls.current.push({ name: 'orders_get_view', gridWasNull, output })
      push('early:get_view', { gridWasNull, ok: output.ok })
    })
    const gridWasNull2 = gridRef.current === null
    void agentTools
      .execute('orders_read_rows', { start: 0, count: 5, columns: null })
      .then((output) => {
        earlyCalls.current.push({ name: 'orders_read_rows', gridWasNull: gridWasNull2, output })
      })
    // 一度だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // WebMCP(無いブラウザでは false)
  useEffect(() => {
    const controller = new AbortController()
    void registerGridAgentTools(agentTools, { signal: controller.signal }).then((ok) => push('webmcp', ok))
    return () => controller.abort()
  }, [agentTools])

  const refetchRef = useRef(refetch)
  useEffect(() => {
    refetchRef.current = refetch
  }, [refetch])
  const rowSelectionEvents = useRef<unknown[]>([])
  const writeErrors = useRef<unknown[]>([])

  const api = useMemo<AppApi>(
    () => ({
      entry,
      log,
      toolCalls: toolCalls.current,
      server: serverSettings,
      stats: serverStats,
      grid: () => gridRef.current,
      get capabilitiesAtAttach() {
        return capsAtAttach.current
      },
      earlyCalls: earlyCalls.current,
      setRefetch,
      refetch: () => refetchRef.current,
      serverOrder: getServerOrder,
      queryServer,
      rowSelectionEvents: rowSelectionEvents.current,
      writeErrors: writeErrors.current,
    }),
    [entry],
  )
  useEffect(() => {
    window.__app = api
  }, [api])

  const last = toolCalls.current.slice(-6).reverse()

  return (
    <div className="app">
      <header>
        <h1>
          D4 受注(serverSide)<small>入口: {entry === 'lazy' ? '/lazy' : '全部入り'}</small>
        </h1>
        <div className="bar">
          <label>
            取り直しの見せ方
            <select data-testid="refetch" value={refetch} onChange={(e) => setRefetch(e.target.value as 'skeleton' | 'keep')}>
              <option value="skeleton">skeleton</option>
              <option value="keep">keep</option>
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              data-testid="fail-saves"
              defaultChecked={serverSettings.failSaves}
              onChange={(e) => {
                serverSettings.failSaves = e.target.checked
              }}
            />
            保存を失敗させる
          </label>
          <a href={entry === 'lazy' ? './full.html' : './'}>{entry === 'lazy' ? '全部入りの入口へ' : '/lazy の入口へ'}</a>
        </div>
      </header>
      <Grid
        ref={setGridRef}
        columns={columns}
        dataSource={dataSource}
        rowKeyGetter={rowKeyGetter}
        enableAdvancedFilter
        filterConditions={2}
        enableRowSelection
        serverSideRefetch={refetch}
        height={480}
        onRowSelectionChange={(model) => {
          rowSelectionEvents.current.push(model)
        }}
        onServerSideWriteError={(error, { updates }) => {
          writeErrors.current.push({ error: String(error), updates: updates.map((u) => ({ rowKey: u.rowKey, changes: u.changes })) })
        }}
      />
      <section className="tool-log" aria-label="道具の記録">
        <h2>道具の記録(新しい順)</h2>
        <ol>
          {last.map((call, index) => (
            <li key={toolCalls.current.length - index}>
              <code>{call.name}</code> → {call.output.ok ? 'ok' : `ok:false ${(call.output as { error: string }).error}`}
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}