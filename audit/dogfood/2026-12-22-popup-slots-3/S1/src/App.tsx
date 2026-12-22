import { useEffect, useMemo, useRef, useState } from 'react'
import {
  SpreadsheetGrid,
  type GridColumn,
  type GridFilterContext,
  type GridState,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'
import { makeOrders, type Order } from './data'

const params = new URLSearchParams(location.search)
if (params.has('dark')) document.documentElement.classList.add('dark')
const KEY = 'orders-view'

const STATUS: Record<string, string> = { open: '受付', shipped: '出荷ずみ', hold: '保留' }
const btn = 'rounded-md border border-slate-300 px-2 py-1 text-xs hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-700'
const primary = 'rounded-md bg-indigo-600 px-2 py-1 text-xs text-white hover:bg-indigo-700'

// ── 状態: 押すとすぐ効く ──
function StatusFilter({ ctx }: { ctx: GridFilterContext }) {
  const selected = (ctx.value ?? []) as string[]
  const toggle = (value: string) => {
    const next = selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value]
    if (next.length > 0) ctx.apply(next)
    else ctx.clear()
  }
  return (
    <div className="flex w-64 flex-col gap-2" data-app-filter="status">
      <strong className="text-sm">状態でしぼる</strong>
      <div className="flex flex-wrap gap-1">
        {ctx.options?.items.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected.includes(option.value)}
            onClick={() => toggle(option.value)}
            className="rounded-full border border-slate-300 px-3 py-1 text-xs aria-pressed:border-indigo-600 aria-pressed:bg-indigo-600 aria-pressed:text-white dark:border-slate-600"
            data-app-chip={option.value}
          >
            {STATUS[option.value] ?? option.label}
          </button>
        ))}
      </div>
    </div>
  )
}

// ── 単価: スライダー 2 本と入力欄。打ちかけにして「適用」 ──
type Range = { min: number; max: number }
const PRICE: Range = { min: 0, max: 1000 }
function PriceFilter({ ctx }: { ctx: GridFilterContext }) {
  const range = (ctx.draft ?? PRICE) as Range
  const set = (patch: Partial<Range>) => ctx.setDraft({ ...range, ...patch })
  return (
    <div className="flex w-72 flex-col gap-2 text-sm" data-app-filter="price">
      <strong>{ctx.title}の幅</strong>
      {(['min', 'max'] as const).map((side) => (
        <label key={side} className="flex items-center gap-2 text-xs">
          {side === 'min' ? '下限' : '上限'}
          <input type="range" min={0} max={1000} step={10} value={range[side]} onChange={(e) => set({ [side]: Number(e.target.value) })} className="grow" data-app-slider={side} />
          <input inputMode="numeric" value={range[side]} onChange={(e) => set({ [side]: Number(e.target.value) || 0 })} className="w-16 rounded border border-slate-300 bg-transparent px-1 py-0.5 text-right dark:border-slate-600" data-app-number={side} />
        </label>
      ))}
      {ctx.footer}
    </div>
  )
}

// ── 取引先: 自分の検索欄つきの一覧と自分のボタン(部品の中に自分の状態を持つ) ──
function CustomerFilter({ ctx }: { ctx: GridFilterContext }) {
  const [word, setWord] = useState('')
  const picked = (ctx.draft ?? []) as string[]
  const items = ctx.options?.items.filter((o) => o.label.includes(word)) ?? []
  return (
    <div className="flex w-72 flex-col gap-2 text-sm" data-app-filter="customer">
      <input type="search" value={word} onChange={(e) => setWord(e.target.value)} placeholder="取引先をさがす" className="rounded border border-slate-300 bg-transparent px-2 py-1 dark:border-slate-600" data-app-search />
      <ul className="max-h-40 overflow-auto">
        {items.map((o) => (
          <li key={o.value}>
            <label className="flex items-center gap-2 px-1 py-0.5">
              <input type="checkbox" checked={picked.includes(o.value)} onChange={(e) => ctx.setDraft(e.target.checked ? [...picked, o.value] : picked.filter((v) => v !== o.value))} data-app-check={o.value} />
              {o.label}
            </label>
          </li>
        ))}
      </ul>
      <div className="flex justify-between">
        <span className="text-xs" data-app-picked>{picked.length} 件</span>
        <span className="flex gap-1">
          <button type="button" className={btn} onClick={() => { ctx.clear(); ctx.close() }} data-app-clear>{ctx.texts.clear}</button>
          <button
            type="button"
            className={primary}
            onClick={() => {
              if (picked.length > 0) ctx.apply()
              else ctx.clear()
              ctx.close()
            }}
            data-app-apply
          >
            {ctx.texts.apply}
          </button>
        </span>
      </div>
    </div>
  )
}

const valueOf = <V,>(filter: unknown) => (filter as { value: V }).value
const columns: GridColumn<Order>[] = [
  { key: 'id', title: 'No', width: 64, align: 'right', editable: false, pinned: 'left' },
  {
    key: 'customer', title: '取引先', width: 150, filterType: 'custom', collectFilterOptions: true,
    filterFn: (row, filter) => valueOf<string[]>(filter).includes(row.customer),
    filterValueFormatter: (value) => { const list = value as string[]; return list.length > 2 ? `${list[0]} ほか ${list.length - 1} 件` : list.join('・') },
    renderFilter: (ctx) => <CustomerFilter ctx={ctx} />,
  },
  { key: 'item', title: '品名', width: 150, filterType: 'text' },
  { key: 'qty', title: '数量', width: 90, align: 'right', editor: { type: 'number' }, filterType: 'number' },
  {
    key: 'price', title: '単価', width: 120, align: 'right', editor: { type: 'number' }, filterType: 'custom',
    filterFn: (row, filter) => { const { min, max } = valueOf<Range>(filter); return row.price >= min && row.price <= max },
    filterValueFormatter: (value) => { const { min, max } = value as Range; return `${min}〜${max} 円` },
    renderFilter: (ctx) => <PriceFilter ctx={ctx} />,
  },
  {
    key: 'status', title: '状態', width: 130, valueFormatter: ({ value }) => STATUS[String(value)] ?? '', filterType: 'custom', collectFilterOptions: true,
    filterFn: (row, filter) => valueOf<string[]>(filter).includes(row.status),
    filterValueFormatter: (value) => (value as string[]).map((v) => STATUS[v] ?? v).join('・'),
    renderFilter: (ctx) => <StatusFilter ctx={ctx} />,
  },
  { key: 'memo', title: '備考', width: 160 },
]

export function App() {
  const [rows, setRows] = useState(() => makeOrders(300))
  const grid = useRef<SpreadsheetGridHandle<Order>>(null)
  const [counts, setCounts] = useState('')
  const [calls, setCalls] = useState(0)
  const initialState = useMemo<GridState | undefined>(() => {
    const saved = localStorage.getItem(KEY)
    return saved ? (JSON.parse(saved) as GridState) : undefined
  }, [])
  const refresh = () => {
    const c = grid.current?.getRowCounts()
    const filters = grid.current?.getState().filters.columnFilters
    setCounts(JSON.stringify({ ...c, filters }))
  }
  useEffect(refresh, [])
  return (
    <main className="mx-auto max-w-5xl p-6">
      <div className="mb-3 flex items-center gap-2">
        <h1 className="text-lg font-semibold">受注の表</h1>
        <button type="button" className={btn} data-app-save onClick={() => localStorage.setItem(KEY, JSON.stringify(grid.current?.getState()))}>見え方を保存</button>
      </div>
      <SpreadsheetGrid
        ref={grid}
        className="order-grid"
        rows={rows}
        columns={columns}
        onRowsChange={setRows}
        rowKeyGetter={(row) => row.id}
        height={460}
        theme="class"
        initialState={initialState}
        headerFilters
        onFiltersChange={() => { setCalls((n) => n + 1); window.setTimeout(refresh, 100) }}
      />
      <output data-app-state data-calls={calls} hidden>{counts}</output>
    </main>
  )
}