import type React from 'react'
import { useCallback, useRef, useState } from 'react'
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle, type SpreadsheetGridProps } from '@ishibashi0112/spreadsheet-grid'

const w = window as unknown as Record<string, unknown>
type Person = { id: number; name: string }
type Vendor = { code: string; name: string; address: { city: string } }
type Order = {
  id: number
  title: string
  owner: Person | null
  approver: Person | null
  assignee: Person | string | null
  vendor: Vendor | null
  due: Date | null
  start: string | null
  tags: string[]
  labels: string[]
  qty: number | null
  done: boolean
  memo: string
}
const PEOPLE: Person[] = [{ id: 1, name: '田中' }, { id: 2, name: '佐藤' }, { id: 3, name: '青木' }]
const VENDORS: Vendor[] = [
  { code: 'V1', name: '東京商事', address: { city: '東京' } },
  { code: 'V2', name: '大阪工業', address: { city: '大阪' } },
]
const TAGS = ['急ぎ', '保留', '輸出'].map((v) => ({ value: v, label: v }))

// 2.6 のころから動いている列定義。setValue はどこにも書いていない
const columns: GridColumn<Order>[] = [
  { key: 'title', title: '件名', width: 110 },
  { key: 'owner', title: '担当', width: 80, valueFormatter: ({ value }) => (value as Person | null)?.name ?? '' },
  { key: 'approver', title: '承認', width: 80, renderCell: ({ row }) => <b>{row.approver?.name}</b> },
  // 文字を onRowsChange で Person に直す列。2.7 では 1 行の逃げ道を足す(ガイドのとおり)
  {
    key: 'assignee', title: '作業', width: 80,
    valueFormatter: ({ value }) => (typeof value === 'string' ? value : (value as Person | null)?.name ?? ''),
    parseClipboardValue: (text) => text,
  },
  {
    key: 'vendor', title: '仕入先', width: 100,
    valueFormatter: ({ value }) => (value as Vendor | null)?.name ?? '',
    editor: {
      type: 'custom',
      render: (ctx) => (
        <select id="vendor" autoFocus defaultValue={(ctx.value as Vendor | null)?.code ?? ''} style={{ width: '100%', height: '100%' }}
          onChange={(e) => ctx.commit(VENDORS.find((v) => v.code === e.target.value) ?? null)}
          onKeyDown={(e) => { if (e.key === 'Escape') ctx.cancel() }}>
          <option value="">-</option>
          {VENDORS.map((v) => <option key={v.code} value={v.code}>{v.name}</option>)}
        </select>
      ),
    },
  },
  { key: 'due', title: '期限', width: 110, editor: { type: 'date' }, valueFormatter: ({ value }) => (value instanceof Date ? value.toLocaleDateString('ja-JP') : String(value ?? '')) },
  { key: 'start', title: '着手', width: 110, editor: { type: 'date' } },
  { key: 'tags', title: 'タグ', width: 120, editor: { type: 'select', multiple: true, options: TAGS } },
  { key: 'labels', title: '印', width: 90, valueFormatter: ({ value }) => (Array.isArray(value) ? value.join('/') : 'こわれた:' + String(value)) },
  { key: 'qty', title: '数量', width: 70, editor: { type: 'number' } },
  { key: 'done', title: '済', width: 50, editor: { type: 'checkbox' } },
  { key: 'memo', title: 'メモ', width: 110 },
]
const p = (i: number) => PEOPLE[i]!
const base = (id: number, o: Partial<Order>): Order => ({
  id, title: `受注${id}`, owner: p(0), approver: p(1), assignee: p(2), vendor: VENDORS[0]!, due: new Date(2026, 11, id), start: '2026-12-01',
  tags: ['急ぎ'], labels: ['A', 'B'], qty: id * 10, done: false, memo: `メモ${id}`, ...o,
})
const INITIAL: Order[] = [
  base(1, {}), base(2, { owner: p(1), approver: p(2), tags: ['保留', '輸出'] }), base(3, { owner: null, vendor: VENDORS[1]!, due: null }),
  base(4, { owner: p(2), labels: [] }), base(5, { assignee: null, memo: '田中さんへ' }), base(6, { owner: p(0) }),
]
/** onRowsChange の中で文字を Person に直す(前からの処理) */
// 直す行が無いときは受け取った配列をそのまま返す(作り直すと「元に戻す」の履歴が切れる。API_REFERENCE の enableUndoRedo)
const fix = (rows: Order[]) => !rows.some((r) => typeof r.assignee === 'string') ? rows : rows.map((r) => {
  if (typeof r.assignee !== 'string') return r
  const name = r.assignee
  return { ...r, assignee: name === '' ? null : PEOPLE.find((x) => x.name === name) ?? null }
})

function Orders(extra: Partial<SpreadsheetGridProps<Order>>) {
  const [rows, setRows] = useState(INITIAL)
  const ref = useRef<SpreadsheetGridHandle<Order>>(null)
  const nextId = useRef(100)
  w.rows = rows
  w.grid = ref
  const onSkipped = useCallback((e: { cells: readonly { columnKey: string; text: string; reason: string; message?: string | undefined }[] }) => {
    ;(w.skipped as unknown[]).push(e.cells.map((c) => ({ key: c.columnKey, text: c.text, reason: c.reason, message: c.message })))
  }, [])
  return (
    <SpreadsheetGrid<Order>
      ref={ref} rows={rows} columns={columns} rowKeyGetter={(r) => r.id} height={420}
      onRowsChange={(next) => { w.calls = Number(w.calls) + 1; setRows(fix(next)) }}
      createRow={() => base(nextId.current++, { title: '', owner: null, memo: '', qty: null })}
      onPasteSkipped={onSkipped} fillHandle trackChanges={{ rows: true }} find={{ replace: true }} {...extra}
    />
  )
}
const views: Record<string, () => React.JSX.Element> = {
  cell: () => <Orders newRow />,
  row: () => <Orders editMode="row" />,
}
w.skipped = []
w.calls = 0
export function App() {
  const v = new URLSearchParams(location.search).get('v') ?? 'cell'
  const View = views[v]!
  return <main><h1>{v}</h1><button id="outside">外</button><View /></main>
}
