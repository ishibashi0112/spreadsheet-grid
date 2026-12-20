// D4(2.2.0 の道具の点検): React 18.3 + Vite。index.html は /lazy の入口、full.html は全部入りの入口で、同じ App を描く。
//   ?table=client(既定)= 手元の行 500 行(メモ・createRow・trackChanges rows・標準の右クリック)
//   ?table=server       = serverSide の 10 万行(擬似サーバー。メモだけ持つ)
//   ほかの URL の指定: pagination=1 / notesLater=1(メモの props を後から足す)/ wrap=forward|plain(自分の部品で包む)/
//   strict=0(StrictMode なし)/ confirm=yes|no|manual|delay / noConfirm=1 / fakeWebmcp=1(main で入れる)/ rows=N
//   AI の代わりに Playwright が window.agentTools.execute(name, input) を呼ぶ。
import { forwardRef, useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import type {
  GridCellNote,
  GridCellNoteChange,
  GridColumn,
  ServerSideDataSource,
  SpreadsheetGrid as FullSpreadsheetGrid,
  SpreadsheetGridHandle,
  SpreadsheetGridProps,
} from '@ishibashi0112/spreadsheet-grid'
import { registerGridAgentTools, useGridAgentTools, type GridAgentToolCall, type GridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai'
import { CATEGORIES, STATUSES, TOTAL_ORDERS, fetchOrders, saveOrders, type Order } from './fakeServer'
import { ToolLog, now, useConfirmHarness, type ConfirmMode, type LogEntry } from './harness'

export type EntryKind = 'lazy' | 'full'

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    __app: any
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    grid: any
    agentTools: GridAgentTools
  }
}

const params = new URLSearchParams(location.search)
const log: LogEntry[] = []
const push = (type: string, detail?: unknown) => {
  log.push({ t: now(), type, detail })
}
const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

// ───────────────────────── 手元の行の表 ─────────────────────────

export type Item = {
  id: number
  code: string
  name: string
  category: string
  qty: number | null
  price: number | null
  cost: number | null
  status: string
  memo: string
}

const NAMES = ['りんご', 'みかん', 'ぶどう', 'もも', 'なし', 'かき', 'いちご', 'メロン']
const makeItems = (count: number): Item[] =>
  Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    code: `P-${String(index + 1).padStart(4, '0')}`,
    name: `${NAMES[index % NAMES.length]} ${index + 1}`,
    category: CATEGORIES[index % CATEGORIES.length] ?? '食品',
    qty: (index * 7) % 120,
    price: 100 + ((index * 13) % 50) * 10,
    // 原価(AI に見せない列)は 4 行に 1 行だけ値がある
    cost: index % 4 === 0 ? 50 + (index % 30) : null,
    status: STATUSES[index % STATUSES.length] ?? '受注',
    memo: index % 9 === 0 ? '要確認' : '',
  }))

const clientColumns: GridColumn<Item>[] = [
  { key: 'code', title: '品番', width: 110, pinned: 'left', editable: false, filterType: 'text' },
  { key: 'name', title: '品名', width: 150, editable: true, filterType: 'text' },
  {
    key: 'category',
    title: '分類',
    width: 100,
    editable: true,
    editor: { type: 'select', options: toOptions(CATEGORIES) },
    filterType: 'set',
    filterOptions: toOptions(CATEGORIES),
  },
  { key: 'qty', title: '在庫', width: 80, align: 'right', editable: true, editor: { type: 'number', min: 0, integer: true }, filterType: 'number' },
  { key: 'price', title: '単価', width: 90, align: 'right', editable: true, editor: { type: 'number', min: 0 }, filterType: 'number' },
  { key: 'cost', title: '原価', width: 80, align: 'right', editable: true, editor: { type: 'number' }, filterType: 'number' },
  {
    key: 'status',
    title: '状態',
    width: 110,
    editable: true,
    editor: { type: 'select', options: toOptions(STATUSES) },
    filterType: 'set',
    filterOptions: toOptions(STATUSES),
  },
  { key: 'memo', title: '備考', width: 140, editable: true, filterType: 'text' },
]

const initialClientNotes: GridCellNote[] = [
  { rowKey: 1, columnKey: 'name', text: '初期のメモ(品名)' },
  { rowKey: 2, columnKey: 'cost', text: '原価のメモ(AI に見せない列)' },
  { rowKey: 3, columnKey: 'qty', text: '見るだけのメモ', readOnly: true },
  { rowKey: 4, columnKey: 'memo', text: '   ' },
]

type GridComponent<T extends object> = ComponentType<SpreadsheetGridProps<T> & { ref?: unknown }>

// 自分の部品でグリッドを包む(React 18 の注意: ref を渡すには forwardRef が要る)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const wrapGrid = (Grid: any, wrap: string | null): any => {
  if (wrap === 'forward') {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const Forward = forwardRef<unknown, any>(function ForwardGrid(props, ref) {
      return <Grid {...props} ref={ref} />
    })
    return Forward
  }
  if (wrap === 'plain') {
    // forwardRef を付けない包み(React 18 では ref が届かない)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return function PlainGrid(props: any) {
      return <Grid {...props} />
    }
  }
  return Grid
}

type PageProps = { entry: EntryKind; Grid: typeof FullSpreadsheetGrid }

function ClientPage({ entry, Grid }: PageProps) {
  const rowCount = Number(params.get('rows') ?? 500)
  const [rows, setRows] = useState<Item[]>(() => makeItems(rowCount))
  const rowsRef = useRef(rows)
  const [notes, setNotes] = useState<GridCellNote[]>(initialClientNotes)
  const notesRef = useRef(notes)
  const [notesOn, setNotesOn] = useState(params.get('notesLater') !== '1')
  const [pagination, setPagination] = useState(params.get('pagination') === '1')
  const [loading, setLoading] = useState(false)
  const [readOnly, setReadOnly] = useState(false)
  const [addMax, setAddMax] = useState<number | true>(true)
  const [description, setDescription] = useState('商品の在庫の表')
  const [, setTick] = useState(0)
  const confirmHarness = useConfirmHarness((params.get('confirm') as ConfirmMode | null) ?? 'yes')
  const gridRef = useRef<SpreadsheetGridHandle<Item> | null>(null)
  const toolCalls = useRef<GridAgentToolCall[]>([])
  const rowsChanges = useRef<{ t: number; length: number; added: number[]; removed: number[] }[]>([])
  const notesChanges = useRef<{ t: number; length: number; change: GridCellNoteChange }[]>([])
  const createRowCalls = useRef(0)
  const nextId = useRef(rowCount + 1)
  const agentVersions = useRef<GridAgentTools[]>([])
  const registerResults = useRef<{ t: number; ok: boolean; version: number }[]>([])
  const GridToUse = useMemo<GridComponent<Item>>(() => wrapGrid(Grid, params.get('wrap')), [Grid])

  useEffect(() => {
    rowsRef.current = rows
  }, [rows])
  useEffect(() => {
    notesRef.current = notes
  }, [notes])

  const setGridRef = useCallback((handle: SpreadsheetGridHandle<Item> | null) => {
    gridRef.current = handle
    window.grid = handle
    if (handle) {
      push('handle:attach', handle.getCapabilities())
    } else {
      push('handle:detach')
    }
  }, [])

  const onRowsChange = useCallback((next: Item[]) => {
    const before = new Set(rowsRef.current.map((row) => row.id))
    const after = new Set(next.map((row) => row.id))
    rowsChanges.current.push({
      t: now(),
      length: next.length,
      added: next.filter((row) => !before.has(row.id)).map((row) => row.id),
      removed: rowsRef.current.filter((row) => !after.has(row.id)).map((row) => row.id),
    })
    rowsRef.current = next
    setRows(next)
  }, [])

  const onCellNotesChange = useCallback((next: GridCellNote[], change: GridCellNoteChange) => {
    notesChanges.current.push({ t: now(), length: next.length, change })
    notesRef.current = next
    setNotes(next)
  }, [])

  const createRow = useCallback((): Item => {
    createRowCalls.current += 1
    const id = nextId.current
    nextId.current += 1
    return { id, code: `NEW-${id}`, name: '', category: '食品', qty: null, price: null, cost: null, status: '受注', memo: '' }
  }, [])

  const onToolCall = useCallback((call: GridAgentToolCall) => {
    toolCalls.current.push(call)
    push('tool', { name: call.name, ok: call.output.ok })
    setTick((n) => n + 1)
  }, [])

  const agentTools = useGridAgentTools<Item>({
    grid: gridRef,
    columns: clientColumns,
    name: 'items',
    description,
    columnHints: { cost: false, qty: '個', price: '円(税抜)' },
    readRows: true,
    readSelection: true,
    editCells: true,
    editNotes: true,
    addRows: addMax === true ? true : { maxRows: addMax },
    deleteRows: true,
    confirm: params.get('noConfirm') === '1' ? undefined : confirmHarness.confirm,
    onToolCall,
  })

  useEffect(() => {
    agentVersions.current.push(agentTools)
    window.agentTools = agentTools
    push('agentTools:new', agentVersions.current.length)
  }, [agentTools])

  // WebMCP へ登録(ガイドの書き方。?fakeWebmcp=1 のときは控えを取る偽物)
  useEffect(() => {
    const controller = new AbortController()
    const version = agentVersions.current.indexOf(agentTools)
    void registerGridAgentTools(agentTools, { signal: controller.signal }).then((ok) => {
      registerResults.current.push({ t: now(), ok, version })
    })
    return () => controller.abort()
  }, [agentTools])

  // 表ができる前(/lazy は機能を読む前)に道具を呼ぶ。StrictMode では effect が 2 回走るので、呼び出しも 2 回になる(アプリの書き方)
  const earlyCalls = useRef<{ t: number; name: string; gridWasNull: boolean; output: unknown }[]>([])
  useEffect(() => {
    const gridWasNull = gridRef.current === null
    for (const [name, input] of [
      ['items_get_view', {}],
      ['items_read_rows', { start: 0, count: 3, columns: null }],
      ['items_set_notes', { notes: [{ rowKey: 5, column: 'name', text: '早いメモ' }] }],
    ] as const) {
      void window.agentTools?.execute(name, input).then((output) => {
        earlyCalls.current.push({ t: now(), name, gridWasNull, output })
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    window.__app = {
      entry,
      table: 'client',
      log,
      toolCalls: toolCalls.current,
      rowsChanges: rowsChanges.current,
      notesChanges: notesChanges.current,
      confirms: confirmHarness.records,
      earlyCalls: earlyCalls.current,
      agentVersions: () => agentVersions.current.length,
      registerResults: registerResults.current,
      createRowCalls: () => createRowCalls.current,
      rows: () => rowsRef.current,
      notes: () => notesRef.current,
      grid: () => gridRef.current,
      setConfirmMode: confirmHarness.setMode,
      answerConfirm: confirmHarness.answer,
      setLoading,
      setReadOnly,
      setPagination,
      setNotesOn,
      setAddMax,
      setDescription,
      setRows: (next: Item[]) => {
        rowsRef.current = next
        setRows(next)
      },
      setNotes: (next: GridCellNote[]) => {
        notesRef.current = next
        setNotes(next)
      },
    }
  }, [entry, confirmHarness.records, confirmHarness.setMode, confirmHarness.answer])

  return (
    <div className="app">
      <header>
        <h1>
          D4 在庫(手元の行)<small>入口: {entry === 'lazy' ? '/lazy' : '全部入り'}</small>
        </h1>
        <div className="bar">
          <label>
            確認
            <select
              data-testid="confirm-mode"
              value={confirmHarness.mode}
              onChange={(event) => confirmHarness.setMode(event.target.value as ConfirmMode)}
            >
              <option value="yes">いつも はい</option>
              <option value="no">いつも いいえ</option>
              <option value="manual">画面で聞く</option>
              <option value="delay">1.5 秒後に はい</option>
            </select>
          </label>
          <label>
            <input type="checkbox" data-testid="notes-on" checked={notesOn} onChange={(event) => setNotesOn(event.target.checked)} />
            メモ(cellNotes)
          </label>
          <label>
            <input type="checkbox" checked={pagination} onChange={(event) => setPagination(event.target.checked)} />
            ページ送り
          </label>
          <label>
            <input type="checkbox" data-testid="loading" checked={loading} onChange={(event) => setLoading(event.target.checked)} />
            loading
          </label>
          <label>
            <input type="checkbox" checked={readOnly} onChange={(event) => setReadOnly(event.target.checked)} />
            readOnly
          </label>
          <span data-testid="counts">
            行 {rows.length} / メモ {notes.length}
          </span>
          <a href={entry === 'lazy' ? `./full.html${location.search}` : `./${location.search}`}>
            {entry === 'lazy' ? '全部入りの入口へ' : '/lazy の入口へ'}
          </a>
        </div>
      </header>
      <GridToUse
        ref={setGridRef}
        columns={clientColumns}
        rows={rows}
        onRowsChange={onRowsChange}
        rowKeyGetter={(row: Item) => row.id}
        createRow={createRow}
        trackChanges={{ rows: true }}
        enableContextMenu="standard"
        cellNotes={notesOn ? notes : undefined}
        onCellNotesChange={notesOn ? onCellNotesChange : undefined}
        pagination={pagination ? { pageSize: 50 } : undefined}
        loading={loading}
        readOnly={readOnly}
        height={460}
      />
      {confirmHarness.dialog}
      <ToolLog calls={toolCalls.current} />
    </div>
  )
}

// ───────────────────────── serverSide の表 ─────────────────────────

const yen = new Intl.NumberFormat('ja-JP')
const dataSource: ServerSideDataSource<Order> = {
  getRows: ({ startIndex, endIndex, query, signal }) => fetchOrders({ startIndex, endIndex, query, signal }),
  updateRows: async ({ updates }) => {
    await saveOrders(updates.map((update) => update.row))
  },
  initialRowCount: TOTAL_ORDERS,
}

const serverColumns: GridColumn<Order>[] = [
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

const initialServerNotes: GridCellNote[] = [
  { rowKey: 1, columnKey: 'customer', text: 'サーバーの行のメモ' },
  { rowKey: 2, columnKey: 'cost', text: '原価のメモ(AI に見せない列)' },
  { rowKey: 90000, columnKey: 'memo', text: '読み込んでいない行のメモ' },
]

function ServerPage({ entry, Grid }: PageProps) {
  const [notes, setNotes] = useState<GridCellNote[]>(initialServerNotes)
  const notesRef = useRef(notes)
  const [, setTick] = useState(0)
  const confirmHarness = useConfirmHarness((params.get('confirm') as ConfirmMode | null) ?? 'yes')
  const gridRef = useRef<SpreadsheetGridHandle<Order> | null>(null)
  const toolCalls = useRef<GridAgentToolCall[]>([])
  const notesChanges = useRef<{ t: number; length: number; change: GridCellNoteChange }[]>([])
  const createRowCalls = useRef(0)
  const GridToUse = useMemo<GridComponent<Order>>(() => wrapGrid(Grid, params.get('wrap')), [Grid])

  useEffect(() => {
    notesRef.current = notes
  }, [notes])

  const setGridRef = useCallback((handle: SpreadsheetGridHandle<Order> | null) => {
    gridRef.current = handle
    window.grid = handle
    push(handle ? 'handle:attach' : 'handle:detach', handle?.getCapabilities())
  }, [])

  const onCellNotesChange = useCallback((next: GridCellNote[], change: GridCellNoteChange) => {
    notesChanges.current.push({ t: now(), length: next.length, change })
    notesRef.current = next
    setNotes(next)
  }, [])

  const onToolCall = useCallback((call: GridAgentToolCall) => {
    toolCalls.current.push(call)
    setTick((n) => n + 1)
  }, [])

  const agentTools = useGridAgentTools<Order>({
    grid: gridRef,
    columns: serverColumns,
    name: 'orders',
    description: '受注の表(サーバーから読む 10 万行)',
    columnHints: { cost: false },
    readRows: true,
    editCells: true,
    editNotes: true,
    addRows: true,
    deleteRows: true,
    confirm: confirmHarness.confirm,
    onToolCall,
  })

  useEffect(() => {
    window.agentTools = agentTools
  }, [agentTools])

  useEffect(() => {
    window.__app = {
      entry,
      table: 'server',
      log,
      toolCalls: toolCalls.current,
      notesChanges: notesChanges.current,
      confirms: confirmHarness.records,
      createRowCalls: () => createRowCalls.current,
      notes: () => notesRef.current,
      grid: () => gridRef.current,
      setConfirmMode: confirmHarness.setMode,
      answerConfirm: confirmHarness.answer,
    }
  }, [entry, confirmHarness.records, confirmHarness.setMode, confirmHarness.answer])

  return (
    <div className="app">
      <header>
        <h1>
          D4 受注(serverSide)<small>入口: {entry === 'lazy' ? '/lazy' : '全部入り'}</small>
        </h1>
      </header>
      <GridToUse
        ref={setGridRef}
        columns={serverColumns}
        dataSource={dataSource}
        rowKeyGetter={(row: Order) => row.id}
        createRow={() => {
          createRowCalls.current += 1
          return { id: -1, code: '', customer: '', category: '', status: '受注', qty: 0, price: 0, cost: 0, orderedAt: '', memo: '' }
        }}
        enableContextMenu="standard"
        cellNotes={notes}
        onCellNotesChange={onCellNotesChange}
        height={460}
      />
      {confirmHarness.dialog}
      <ToolLog calls={toolCalls.current} />
    </div>
  )
}

export function App(props: PageProps) {
  return params.get('table') === 'server' ? <ServerPage {...props} /> : <ClientPage {...props} />
}