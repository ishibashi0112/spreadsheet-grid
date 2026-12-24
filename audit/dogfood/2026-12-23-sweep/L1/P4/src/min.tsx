// 最小再現: serverSide + serverSideRefetch(?refetch=skeleton で既定の見せ方)
import { StrictMode, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { SpreadsheetGrid, type GridColumn, type ServerSideDataSource, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid'
import '@ishibashi0112/spreadsheet-grid/style.css'

type Row = { id: number; name: string; city: string; amount: number }
const db: Row[] = Array.from({ length: 1000 }, (_, i) => ({ id: i + 1, name: `name ${String(i + 1).padStart(4, '0')}`, city: `city ${(i * 7) % 13}`, amount: (i * 37) % 1000 }))
type W = { __db: Row[]; __delay: number; __saveDelay: number; __failSave: boolean; __log: unknown[]; __grid: unknown }
const w = window as unknown as W
w.__db = db
w.__delay = 300
w.__saveDelay = 500
w.__failSave = false
w.__log = []
const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(t)
      reject(signal.reason)
    })
  })
type Query = { sort?: { columnKey: string; direction: 'asc' | 'desc' }[] }
const applyQuery = (query: Query) => {
  const rows = db.slice()
  const s = query.sort?.[0]
  if (s) {
    const k = s.columnKey as keyof Row
    rows.sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : a.id - b.id) * (s.direction === 'desc' ? -1 : 1))
  }
  return rows
}
const dataSource: ServerSideDataSource<Row> = {
  getRows: async ({ startIndex, endIndex, query, signal }) => {
    w.__log.push({ type: 'get', startIndex, endIndex, query })
    await sleep(w.__delay, signal)
    const rows = applyQuery(query as Query)
    return { rows: rows.slice(startIndex, endIndex).map((r) => ({ ...r })), totalRowCount: rows.length }
  },
  updateRows: async ({ updates }) => {
    const fail = w.__failSave
    w.__log.push({ type: 'update', updates: updates.map((u) => ({ rowKey: u.rowKey, changes: u.changes.map((c) => [c.columnKey, c.newValue]) })) })
    await sleep(w.__saveDelay)
    if (fail) throw new Error('save failed')
    for (const u of updates) for (const c of u.changes) (db[Number(u.rowKey) - 1] as Record<string, unknown>)[c.columnKey] = c.newValue
  },
}
const columns: GridColumn<Row>[] = [
  { key: 'id', title: 'ID', width: 80, editable: false },
  { key: 'name', title: 'Name', width: 200 },
  { key: 'city', title: 'City', width: 160 },
  { key: 'amount', title: 'Amount', width: 120, editor: { type: 'number' } },
]
const refetch = new URLSearchParams(location.search).get('refetch') === 'skeleton' ? 'skeleton' : 'keep'
function App() {
  const ref = useRef<SpreadsheetGridHandle<Row>>(null)
  w.__grid = ref
  return <SpreadsheetGrid ref={ref} dataSource={dataSource} columns={columns} rowKeyGetter={(r) => r.id} serverSideRefetch={refetch} height={600} />
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
