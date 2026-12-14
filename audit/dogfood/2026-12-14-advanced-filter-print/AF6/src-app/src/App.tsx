// 受注台帳。1.20.0 までの書き方(詳細フィルター・印刷は使わない)。
//   ?view=main | manual | server | ai | group | label | tree で表を切り替える。
import { useMemo, useRef, useState } from 'react'
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridColumn,
  type GridColumnGroup,
  type GridFilterState,
  type GridState,
  type SpreadsheetGridHandle,
  type ServerSideDataSource,
} from '@ishibashi0112/spreadsheet-grid'
import { GridAskBar, type GridAsk } from '@ishibashi0112/spreadsheet-grid/ai'
import '@ishibashi0112/spreadsheet-grid/style.css'
import { AREAS, OWNERS, STATUSES, createOrders, type Order } from './data'
import { createFakeServer } from './fakeServer'
import { log } from './log'

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

export const columns: GridColumn<Order>[] = [
  { key: 'id', title: '受注番号', width: 110, pinned: 'left', filterType: 'text' },
  { key: 'customer', title: '顧客名', width: 150, editable: true, filterType: 'textSet' },
  {
    key: 'owner',
    title: '担当',
    width: 90,
    editable: true,
    editor: { type: 'select', options: toOptions(OWNERS) },
    filterType: 'select',
  },
  {
    key: 'area',
    title: '地域',
    width: 90,
    editable: true,
    editor: { type: 'select', options: toOptions(AREAS) },
    filterType: 'set',
  },
  {
    key: 'qty',
    title: '数量',
    width: 80,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0 },
    filterType: 'number',
    aggFunc: 'sum',
  },
  {
    key: 'amount',
    title: '金額',
    width: 120,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0 },
    valueFormatter: numberFormatter({ maximumFractionDigits: 0 }),
    filterType: 'numberSet',
    aggFunc: 'sum',
    conditionalFormat: { colorScale: {} },
  },
  { key: 'orderedAt', title: '受注日', width: 120, editable: true, editor: { type: 'date' }, filterType: 'dateSet' },
  {
    key: 'status',
    title: '状態',
    width: 100,
    editable: true,
    editor: { type: 'select', options: toOptions(STATUSES) },
    filterType: 'set',
    conditionalFormat: { chips: { 見積: 'info', 受注: 'good', 出荷済: 'neutral', 請求済: 'good', 取消: 'critical' } },
  },
  { key: 'confirmed', title: '確定', width: 70, editable: true, editor: { type: 'checkbox' } },
  { key: 'note', title: '備考', width: 150, editable: true, filterType: 'text' },
]

const columnGroups: GridColumnGroup[] = [
  { key: 'money', title: '数値', children: ['qty', 'amount'] },
]

type View = 'main' | 'manual' | 'server' | 'ai' | 'group' | 'label' | 'tree'
const params = new URLSearchParams(location.search)
const view = (params.get('view') ?? 'main') as View
const withInit = params.get('init') === '1'

declare global {
  interface Window {
    __grid?: SpreadsheetGridHandle<Order> | null
  }
}

function useLoggedGridProps(name: string) {
  return {
    onFiltersChange: (filters: GridFilterState) => log(`${name}:onFiltersChange`, filters),
    onStateChange: (state: GridState) => log(`${name}:onStateChange`, state),
    onSortChange: (sort: unknown) => log(`${name}:onSortChange`, sort),
  }
}

function MainView() {
  const [rows, setRows] = useState(() => createOrders(400))
  const gridRef = useRef<SpreadsheetGridHandle<Order>>(null)
  const [cols, setCols] = useState(columns)
  const logged = useLoggedGridProps('main')
  const initialState = useMemo(
    () =>
      withInit
        ? {
            filters: {
              globalText: '',
              columnFilters: { area: { kind: 'set' as const, mode: 'include' as const, values: ['関東', '近畿'] } },
            },
            sort: [{ columnKey: 'amount', direction: 'desc' as const }],
          }
        : undefined,
    [],
  )
  return (
    <div className="app">
      <header className="toolbar">
        <h1>受注台帳</h1>
        <button type="button" onClick={() => log('csv', gridRef.current?.exportCsv())}>
          CSV
        </button>
        <button type="button" onClick={() => gridRef.current?.openFilterManager()}>
          フィルター管理
        </button>
        <input aria-label="メモ(グリッドの外)" placeholder="グリッドの外の入力欄" />
      </header>
      <div className="grid-area">
        <SpreadsheetGrid
          ref={(handle) => {
            gridRef.current = handle
            window.__grid = handle
          }}
          rows={rows}
          columns={cols}
          onColumnsChange={setCols}
          columnGroups={columnGroups}
          onRowsChange={setRows}
          rowKeyGetter={(row) => row.id}
          height="100%"
          headerFilters
          filterConditions={2}
          showFilterChipBar
          copyFormat="rich"
          totalRow
          initialState={initialState}
          {...logged}
        />
      </div>
    </div>
  )
}

function ManualView() {
  const all = useMemo(() => createOrders(400), [])
  const [filters, setFilters] = useState<GridFilterState | null>(null)
  const gridRef = useRef<SpreadsheetGridHandle<Order>>(null)
  // 自前の絞り込み(地域の set と全体の検索だけ)
  const rows = useMemo(() => {
    if (!filters) return all
    const area = filters.columnFilters.area
    const text = filters.globalText.trim()
    return all.filter((row) => {
      if (area && area.kind === 'set') {
        const hit = area.values.includes(row.area)
        if ((area.mode ?? 'include') === 'include' ? !hit : hit) return false
      }
      if (text && !Object.values(row).some((v) => String(v ?? '').includes(text))) return false
      return true
    })
  }, [all, filters])
  return (
    <div className="app">
      <header className="toolbar">
        <h1>受注台帳(manualFiltering)</h1>
        <span data-testid="manual-count">{rows.length} 行</span>
      </header>
      <div className="grid-area">
        <SpreadsheetGrid
          ref={(handle) => {
            gridRef.current = handle
            window.__grid = handle
          }}
          rows={rows}
          columns={columns}
          rowKeyGetter={(row) => row.id}
          height="100%"
          manualFiltering
          showFilterChipBar
          onFiltersChange={(next) => {
            log('manual:onFiltersChange', next)
            setFilters(next)
          }}
          onStateChange={(state) => log('manual:onStateChange', state)}
        />
      </div>
    </div>
  )
}

function ServerView() {
  const server = useMemo(() => createFakeServer(createOrders(3000)), [])
  const dataSource = useMemo<ServerSideDataSource<Order>>(
    () => ({
      initialRowCount: 3000,
      getRows: async (p) => {
        log('server:getRows', { startIndex: p.startIndex, endIndex: p.endIndex, query: p.query })
        return server.getRows(p)
      },
    }),
    [server],
  )
  const gridRef = useRef<SpreadsheetGridHandle<Order>>(null)
  const logged = useLoggedGridProps('server')
  const serverColumns = useMemo(
    () =>
      columns.map((c) =>
        c.key === 'area'
          ? { ...c, filterOptions: toOptions(AREAS) }
          : c.key === 'status'
            ? { ...c, filterOptions: toOptions(STATUSES) }
            : c.key === 'owner'
              ? { ...c, filterOptions: toOptions(OWNERS) }
              : c,
      ),
    [],
  )
  return (
    <div className="app">
      <header className="toolbar">
        <h1>受注台帳(serverSide)</h1>
      </header>
      <div className="grid-area">
        <SpreadsheetGrid
          ref={(handle) => {
            gridRef.current = handle
            window.__grid = handle
          }}
          dataSource={dataSource}
          columns={serverColumns}
          rowKeyGetter={(row) => row.id}
          height="100%"
          showFilterChipBar
          headerFilters
          {...logged}
        />
      </div>
    </div>
  )
}

// 擬似の AI。決まった答えを返す。
const fakeAsk: GridAsk = async (request) => {
  log('ai:request', { text: request.text })
  await new Promise((r) => setTimeout(r, 150))
  if (request.text.includes('関東')) {
    return {
      mode: 'replace',
      filters: [{ column: 'area', op: 'in', value: null, values: ['関東'], to: null }],
      sort: null,
      search: null,
      hide: [],
      show: [],
      unsupported: null,
    }
  }
  if (request.text.includes('さらに')) {
    return {
      mode: 'refine',
      filters: [{ column: 'amount', op: '>=', value: '300000', values: null, to: null }],
      sort: null,
      search: null,
      hide: [],
      show: [],
      unsupported: null,
    }
  }
  return {
    mode: 'replace',
    filters: [],
    sort: [{ column: 'amount', direction: 'desc' }],
    search: null,
    hide: [],
    show: [],
    unsupported: null,
  }
}

function AiView() {
  const [rows, setRows] = useState(() => createOrders(400))
  const gridRef = useRef<SpreadsheetGridHandle<Order>>(null)
  const logged = useLoggedGridProps('ai')
  return (
    <div className="app">
      <header className="toolbar">
        <h1>受注台帳(AI)</h1>
      </header>
      <GridAskBar
        grid={gridRef}
        columns={columns}
        ask={fakeAsk}
        onApply={(e) => log('ai:onApply', { text: e.text, dropped: e.dropped, unsupported: e.unsupported })}
        onError={(e) => log('ai:onError', String(e))}
        examples={['関東だけ', '金額の高い順']}
      />
      <div className="grid-area">
        <SpreadsheetGrid
          ref={(handle) => {
            gridRef.current = handle
            window.__grid = handle
          }}
          rows={rows}
          columns={columns}
          onRowsChange={setRows}
          rowKeyGetter={(row) => row.id}
          height="100%"
          showFilterChipBar
          {...logged}
        />
      </div>
    </div>
  )
}

function GroupView() {
  const [rows, setRows] = useState(() => createOrders(400))
  const groupColumns = useMemo(() => columns.map((c) => (c.key === 'area' ? { ...c, rowGroup: true } : c)), [])
  const logged = useLoggedGridProps('group')
  return (
    <div className="app">
      <div className="grid-area">
        <SpreadsheetGrid
          ref={(handle) => {
            window.__grid = handle
          }}
          rows={rows}
          columns={groupColumns}
          onRowsChange={setRows}
          rowKeyGetter={(row) => row.id}
          height="100%"
          showFilterChipBar
          {...logged}
        />
      </div>
    </div>
  )
}

type LabelOrOrder = Order & { kind?: 'label'; label?: string }

function LabelView() {
  const [rows, setRows] = useState<LabelOrOrder[]>(() => {
    const orders = createOrders(240)
    const out: LabelOrOrder[] = []
    for (const area of AREAS) {
      out.push({ ...orders[0], id: `L-${area}`, kind: 'label', label: `${area}の受注` })
      out.push(...orders.filter((o) => o.area === area))
    }
    return out
  })
  const logged = useLoggedGridProps('label')
  return (
    <div className="app">
      <div className="grid-area">
        <SpreadsheetGrid<LabelOrOrder>
          ref={(handle) => {
            window.__grid = handle as unknown as SpreadsheetGridHandle<Order>
          }}
          rows={rows}
          columns={columns as GridColumn<LabelOrOrder>[]}
          onRowsChange={setRows}
          rowKeyGetter={(row) => row.id}
          height="100%"
          showFilterChipBar
          labelRow={{ isLabelRow: (row) => row.kind === 'label', getLabel: (row) => row.label ?? '' }}
          {...logged}
        />
      </div>
    </div>
  )
}

type TreeOrder = Order & { parentId: string | null }

function TreeView() {
  const [rows, setRows] = useState<TreeOrder[]>(() => {
    const orders = createOrders(200)
    return orders.map((o, i) => ({ ...o, parentId: i % 5 === 0 ? null : orders[i - (i % 5)].id }))
  })
  const logged = useLoggedGridProps('tree')
  return (
    <div className="app">
      <div className="grid-area">
        <SpreadsheetGrid<TreeOrder>
          ref={(handle) => {
            window.__grid = handle as unknown as SpreadsheetGridHandle<Order>
          }}
          rows={rows}
          columns={columns as unknown as GridColumn<TreeOrder>[]}
          onRowsChange={setRows}
          rowKeyGetter={(row) => row.id}
          treeData={{ getParentKey: (row) => row.parentId, column: 'customer' }}
          height="100%"
          showFilterChipBar
          {...logged}
        />
      </div>
    </div>
  )
}

export function App() {
  switch (view) {
    case 'manual':
      return <ManualView />
    case 'server':
      return <ServerView />
    case 'ai':
      return <AiView />
    case 'group':
      return <GroupView />
    case 'label':
      return <LabelView />
    case 'tree':
      return <TreeView />
    default:
      return <MainView />
  }
}
