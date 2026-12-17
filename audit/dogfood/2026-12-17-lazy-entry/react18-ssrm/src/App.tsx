// /lazy の点検用アプリ(React 18.3 + StrictMode)。
//   表 1: サーバーサイド行モデル(擬似サーバー・書き戻し・遅延・失敗)。
//   表 2: クライアントの行。チェックボックスで後から読む機能を足し、dataSource の付け外しも試す。
// 画面の操作のほか、Playwright から window.__app で設定を変える(フォーカスを動かさずに機能を足すため)。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ENTRY,
  SpreadsheetGrid,
  numberFormatter,
  preloadGridFeatures,
  type GridColumn,
  type GridContextMenuEntry,
  type GridContextMenuParams,
  type GridRowValidationResult,
  type ServerSideDataSource,
  type SpreadsheetGridHandle,
} from '@grid'
import {
  CATEGORIES,
  STATUSES,
  TOTAL_ORDERS,
  createProductServer,
  fetchOrders,
  saveOrders,
  serverSettings,
  serverStats,
  type Order,
} from './fakeServer'

// ---------- 記録 ----------
type LogEntry = { t: number; table: string; type: string; detail?: unknown }
const log: LogEntry[] = []
const listeners = new Set<() => void>()
const push = (table: string, type: string, detail?: unknown) => {
  log.push({ t: Math.round(performance.now()), table, type, detail })
  for (const listener of listeners) listener()
}
const handleIds = new WeakMap<object, number>()
let nextHandleId = 1
const handleId = (handle: object | null) => {
  if (handle === null) return null
  let id = handleIds.get(handle)
  if (id === undefined) {
    id = nextHandleId++
    handleIds.set(handle, id)
  }
  return id
}

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

// ---------- 表 1(SSRM) ----------
const orderDataSource: ServerSideDataSource<Order> = {
  getRows: ({ startIndex, endIndex, query, signal }) => fetchOrders({ startIndex, endIndex, query, signal }),
  updateRows: async ({ updates }) => {
    await saveOrders(updates.map((update) => update.row))
  },
  initialRowCount: TOTAL_ORDERS,
}

const orderColumns: GridColumn<Order>[] = [
  { key: 'code', title: '受注番号', width: 130, pinned: 'left', filterType: 'text' },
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
  { key: 'qty', title: '数量', width: 90, align: 'right', editable: true, editor: { type: 'number', min: 0, step: 1 }, filterType: 'number' },
  {
    key: 'price',
    title: '単価',
    width: 110,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0 },
    valueFormatter: numberFormatter(),
    filterType: 'number',
  },
  { key: 'orderedAt', title: '受注日', width: 110, filterType: 'date' },
]

const orderKey = (row: Order) => row.id

type T1Config = {
  mounted: boolean
  refetch: 'skeleton' | 'keep'
  find: boolean
  fillHandle: boolean
  contextMenu: 'off' | 'standard'
  refreshToken: number
}

// ---------- 表 2(クライアント) ----------
export type Product = {
  id: number
  code: string
  name: string
  category: string
  qty: number | null
  price: number | null
  memo: string
}

const productColumns: GridColumn<Product>[] = [
  { key: 'code', title: '品番', width: 110, pinned: 'left', filterType: 'text' },
  { key: 'name', title: '品名', width: 160, editable: true, filterType: 'text' },
  { key: 'category', title: '分類', width: 100, editable: true, editor: { type: 'select', options: toOptions(CATEGORIES) }, filterType: 'set' },
  { key: 'qty', title: '数量', width: 80, align: 'right', editable: true, editor: { type: 'number', min: 0 }, filterType: 'number' },
  { key: 'price', title: '単価', width: 100, align: 'right', editable: true, editor: { type: 'number', min: 0 }, valueFormatter: numberFormatter() },
  { key: 'memo', title: 'メモ', width: 160, editable: true },
]

const makeProducts = (count: number): Product[] =>
  Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    code: `P-${String(i + 1).padStart(4, '0')}`,
    name: `製品 ${i + 1}`,
    category: CATEGORIES[i % CATEGORIES.length],
    qty: (i * 7) % 50,
    price: 100 * ((i % 30) + 1),
    memo: '',
  }))

let nextProductId = 100_000
const productKey = (row: Product) => row.id
const createProduct = (): Product => {
  nextProductId += 1
  return { id: nextProductId, code: `N-${nextProductId}`, name: '', category: CATEGORIES[0], qty: null, price: null, memo: '' }
}
const validateProduct = (row: Product): GridRowValidationResult => {
  if (row.name.trim() === '') return { name: '品名を入れてください' }
  if (row.qty !== null && row.qty > 999) return { qty: '数量は 999 まで' }
  return undefined
}

type T2Config = {
  mounted: boolean
  fillHandle: boolean
  rowDrag: boolean
  contextMenu: 'off' | 'custom' | 'defaults' | 'standard'
  rowEdit: boolean
  pagination: boolean
  newRow: boolean
  find: boolean
  server: boolean
  keyOnServerSwitch: boolean
  loading: boolean
}

// ---------- window.__app ----------
type AppApi = {
  entry: string
  log: LogEntry[]
  server: typeof serverSettings
  stats: typeof serverStats
  setT1: (patch: Partial<T1Config>) => void
  setT2: (patch: Partial<T2Config>) => void
  t1: () => SpreadsheetGridHandle<Order> | null
  t2: () => SpreadsheetGridHandle<Product> | null
  rows2: () => Product[]
  setRows2: (rows: Product[]) => void
  config: () => { t1: T1Config; t2: T2Config }
  preload: (names?: readonly string[]) => Promise<void>
  renders: { t1: number; t2: number }
}
declare global {
  interface Window {
    __app: AppApi
  }
}

const renders = { t1: 0, t2: 0 }

function Checkbox({ label, checked, onChange, testId }: { label: string; checked: boolean; onChange: (v: boolean) => void; testId: string }) {
  return (
    <label>
      <input type="checkbox" data-testid={testId} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}

export function App() {
  const [, forceLog] = useState(0)
  useEffect(() => {
    const listener = () => forceLog((n) => n + 1)
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, [])

  // ---- 表 1 ----
  const [t1, setT1State] = useState<T1Config>({ mounted: !new URLSearchParams(location.search).has('not1'), refetch: 'skeleton', find: false, fillHandle: false, contextMenu: 'off', refreshToken: 0 })
  const t1Ref = useRef<SpreadsheetGridHandle<Order> | null>(null)
  const t1RefCallback = useCallback((handle: SpreadsheetGridHandle<Order> | null) => {
    t1Ref.current = handle
    push('t1', 'ref', handleId(handle))
  }, [])

  // ---- 表 2 ----
  const [t2, setT2State] = useState<T2Config>({
    mounted: true,
    fillHandle: false,
    rowDrag: false,
    contextMenu: 'off',
    rowEdit: false,
    pagination: false,
    newRow: false,
    find: false,
    server: false,
    keyOnServerSwitch: false,
    loading: false,
  })
  const [rows2, setRows2] = useState<Product[]>(() => makeProducts(300))
  const rows2Holder = useRef(rows2)
  rows2Holder.current = rows2
  const t2Ref = useRef<SpreadsheetGridHandle<Product> | null>(null)
  const t2RefCallback = useCallback((handle: SpreadsheetGridHandle<Product> | null) => {
    t2Ref.current = handle
    push('t2', 'ref', handleId(handle))
  }, [])

  const productServer = useMemo(
    () => (t2.server ? createProductServer(() => rows2Holder.current) : null),
    // 切り替えた時点の行を「サーバーの中身」にする
    [t2.server],
  )
  const productDataSource = useMemo<ServerSideDataSource<Product> | undefined>(
    () =>
      productServer === null
        ? undefined
        : {
            getRows: (params) => productServer.getRows(params),
            updateRows: async ({ updates }) => {
              await productServer.updateRows(updates.map((update) => update.row))
            },
          },
    [productServer],
  )

  const getContextMenuItems = useCallback(
    (params: GridContextMenuParams<Product>): readonly GridContextMenuEntry[] => [
      { kind: 'label', label: '独自の項目' },
      {
        id: 'log-row',
        label: 'この行を記録',
        onSelect: () => push('t2', 'menu:log-row', { rowKey: 'rowKey' in params.target ? params.target.rowKey : null }),
      },
      'separator',
      'copy',
      ...params.defaultItems,
    ],
    [],
  )

  const getDefaultItemsOnly = useCallback((params: GridContextMenuParams<Product>): readonly GridContextMenuEntry[] => params.defaultItems, [])

  window.__app = {
    entry: ENTRY,
    log,
    server: serverSettings,
    stats: serverStats,
    setT1: (patch) => setT1State((prev) => ({ ...prev, ...patch })),
    setT2: (patch) => setT2State((prev) => ({ ...prev, ...patch })),
    t1: () => t1Ref.current,
    t2: () => t2Ref.current,
    rows2: () => rows2Holder.current,
    setRows2,
    config: () => ({ t1, t2 }),
    preload: (names) => preloadGridFeatures(names as never),
    renders,
  }

  renders.t1 += 1
  renders.t2 += 1

  const t2Key = t2.keyOnServerSwitch ? (t2.server ? 'server' : 'client') : 'same'

  return (
    <div className="app">
      <div className="bar">
        <span className="entry" data-testid="entry">
          入口: {ENTRY === 'lazy' ? '/lazy' : '全部入り'}
        </span>
        <label>
          読み込みの遅延(ms)
          <input
            type="number"
            defaultValue={serverSettings.readDelayMs}
            style={{ width: 70 }}
            onChange={(e) => {
              serverSettings.readDelayMs = Number(e.target.value)
            }}
          />
        </label>
        <Checkbox testId="fail-reads" label="取得を失敗させる" checked={false} onChange={(v) => (serverSettings.failReads = v)} />
        <Checkbox testId="fail-saves" label="保存を失敗させる" checked={false} onChange={(v) => (serverSettings.failSaves = v)} />
        <button
          type="button"
          onClick={() => {
            preloadGridFeatures().then(
              () => push('app', 'preload:ok'),
              (error: unknown) => push('app', 'preload:error', String(error)),
            )
          }}
        >
          すべての機能を先に読む
        </button>
      </div>

      <h2>表 1: 受注(サーバーサイド行モデル・{TOTAL_ORDERS.toLocaleString()} 件)</h2>
      <div className="bar">
        <Checkbox testId="t1-mounted" label="表を出す" checked={t1.mounted} onChange={(v) => setT1State((p) => ({ ...p, mounted: v }))} />
        <Checkbox
          testId="t1-keep"
          label='取り直しの間は前の行(serverSideRefetch="keep")'
          checked={t1.refetch === 'keep'}
          onChange={(v) => setT1State((p) => ({ ...p, refetch: v ? 'keep' : 'skeleton' }))}
        />
        <Checkbox testId="t1-find" label="検索(find)" checked={t1.find} onChange={(v) => setT1State((p) => ({ ...p, find: v }))} />
        <Checkbox testId="t1-fill" label="フィルハンドル" checked={t1.fillHandle} onChange={(v) => setT1State((p) => ({ ...p, fillHandle: v }))} />
        <Checkbox
          testId="t1-menu"
          label='右クリック "standard"'
          checked={t1.contextMenu === 'standard'}
          onChange={(v) => setT1State((p) => ({ ...p, contextMenu: v ? 'standard' : 'off' }))}
        />
        <button type="button" data-testid="t1-refresh" onClick={() => t1Ref.current?.refreshServerSide()}>
          refreshServerSide()
        </button>
        <button type="button" data-testid="t1-token" onClick={() => setT1State((p) => ({ ...p, refreshToken: p.refreshToken + 1 }))}>
          serverSideRefreshToken + 1
        </button>
        <button type="button" data-testid="t1-retry" onClick={() => t1Ref.current?.retryServerSideLoads()}>
          retryServerSideLoads()
        </button>
      </div>
      <div className="grid-box" data-testid="t1">
        {t1.mounted && (
          <SpreadsheetGrid
            ref={t1RefCallback}
            dataSource={orderDataSource}
            columns={orderColumns}
            rowKeyGetter={orderKey}
            height="100%"
            serverSideRefetch={t1.refetch}
            serverSideRefreshToken={t1.refreshToken}
            find={t1.find}
            fillHandle={t1.fillHandle}
            enableContextMenu={t1.contextMenu === 'standard' ? 'standard' : false}
            onServerSideLoadError={(error, params) => push('t1', 'loadError', { message: String(error), ...params })}
            onServerSideWriteError={(error, params) => push('t1', 'writeError', { message: String(error), count: params.updates.length })}
          />
        )}
      </div>

      <h2>表 2: 製品(クライアントの行 {rows2.length} 件)</h2>
      <div className="bar">
        <Checkbox testId="t2-mounted" label="表を出す" checked={t2.mounted} onChange={(v) => setT2State((p) => ({ ...p, mounted: v }))} />
        <Checkbox testId="t2-fill" label="fillHandle" checked={t2.fillHandle} onChange={(v) => setT2State((p) => ({ ...p, fillHandle: v }))} />
        <Checkbox testId="t2-drag" label="enableRowDrag" checked={t2.rowDrag} onChange={(v) => setT2State((p) => ({ ...p, rowDrag: v }))} />
        <label>
          右クリック
          <select
            data-testid="t2-menu"
            value={t2.contextMenu}
            onChange={(e) => setT2State((p) => ({ ...p, contextMenu: e.target.value as T2Config['contextMenu'] }))}
          >
            <option value="off">なし</option>
            <option value="custom">独自の項目(getContextMenuItems)</option>
            <option value="defaults">params.defaultItems だけを返す</option>
            <option value="standard">"standard"</option>
          </select>
        </label>
        <Checkbox testId="t2-rowedit" label='editMode="row" + validateRow' checked={t2.rowEdit} onChange={(v) => setT2State((p) => ({ ...p, rowEdit: v }))} />
        <Checkbox testId="t2-page" label="pagination" checked={t2.pagination} onChange={(v) => setT2State((p) => ({ ...p, pagination: v }))} />
        <Checkbox testId="t2-newrow" label="newRow" checked={t2.newRow} onChange={(v) => setT2State((p) => ({ ...p, newRow: v }))} />
        <Checkbox testId="t2-loading" label="loading" checked={t2.loading} onChange={(v) => setT2State((p) => ({ ...p, loading: v }))} />
        <Checkbox testId="t2-find" label="find" checked={t2.find} onChange={(v) => setT2State((p) => ({ ...p, find: v }))} />
        <Checkbox testId="t2-server" label="dataSource(サーバー)" checked={t2.server} onChange={(v) => setT2State((p) => ({ ...p, server: v }))} />
        <Checkbox
          testId="t2-key"
          label="切り替えで key を変える"
          checked={t2.keyOnServerSwitch}
          onChange={(v) => setT2State((p) => ({ ...p, keyOnServerSwitch: v }))}
        />
      </div>
      <div className="grid-box" data-testid="t2">
        {t2.mounted && (
          <SpreadsheetGrid
            key={t2Key}
            ref={t2RefCallback}
            {...(productDataSource !== undefined ? { dataSource: productDataSource } : { rows: rows2, onRowsChange: setRows2 })}
            columns={productColumns}
            rowKeyGetter={productKey}
            createRow={createProduct}
            height="100%"
            fillHandle={t2.fillHandle}
            enableRowDrag={t2.rowDrag}
            onRowMove={(params) => push('t2', 'rowMove', { rowKey: params.rowKey, from: params.fromIndex, to: params.toIndex })}
            enableContextMenu={t2.contextMenu === 'standard' ? 'standard' : t2.contextMenu !== 'off'}
            {...(t2.contextMenu === 'custom' ? { getContextMenuItems } : t2.contextMenu === 'defaults' ? { getContextMenuItems: getDefaultItemsOnly } : {})}
            {...(t2.rowEdit
              ? {
                  editMode: 'row' as const,
                  validateRow: validateProduct,
                  onRowEditStart: (params: { rowKey: unknown }) => push('t2', 'rowEditStart', params.rowKey),
                  onRowEditStop: (params: { rowKey: unknown; reason: string; changed: boolean }) =>
                    push('t2', 'rowEditStop', { rowKey: params.rowKey, reason: params.reason, changed: params.changed }),
                }
              : {})}
            pagination={t2.pagination ? { pageSize: 20, pageSizeOptions: [20, 50] } : false}
            {...(t2.pagination ? { onPageChange: (info: { page: number }) => push('t2', 'page', info.page) } : {})}
            newRow={t2.newRow}
            find={t2.find}
            loading={t2.loading}
            onServerSideLoadError={(error) => push('t2', 'loadError', String(error))}
            onServerSideWriteError={(error) => push('t2', 'writeError', String(error))}
          />
        )}
      </div>

      <div className="log" data-testid="log">
        {log
          .slice(-30)
          .map((entry) => `${entry.t} ${entry.table} ${entry.type} ${entry.detail === undefined ? '' : JSON.stringify(entry.detail)}`)
          .join('\n')}
      </div>
    </div>
  )
}