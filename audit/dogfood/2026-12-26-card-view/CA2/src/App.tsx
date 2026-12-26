import { Extreme } from './Extreme'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type GridColumn, type SpreadsheetGridHandle, type CellEditorContext, type GridView, type GridChanges, numberFormatter } from '@ishibashi0112/spreadsheet-grid/lite'
import { Grid, TrialGrid } from './grid'
import { COLORS, MATERIALS, PEOPLE, STATUS, TAGS, makeLines, withLabels, type Line, type Order } from './data'
import { dataSource, server } from './server'

const q = new URLSearchParams(location.search)
const flag = (k: string) => q.has(k)
type AppWindow = Window & { app: Record<string, unknown> }
const app = ((window as unknown as AppWindow).app = {} as Record<string, unknown>)
app.server = server
const log: { t: string; v?: unknown }[] = []
app.log = log

const num = numberFormatter()
const yen = (p: { value: unknown }) => { const t = num(p); return t ? `¥${t}` : '' }
const ORDER_COLUMNS: GridColumn<Order>[] = [
  { key: 'no', title: '受注番号', width: 110, editable: false, filterType: 'text' },
  { key: 'customer', title: '得意先', width: 200, filterType: 'text', validationMode: 'reject', validate: ({ value }) => (value ? true : '得意先は必須です') },
  { key: 'status', title: '状態', width: 100, editor: { type: 'select', options: STATUS }, filterType: 'set', filterOptions: STATUS,
    conditionalFormat: { chips: { 受付: 'neutral', 手配中: 'info', 出荷済: 'good', 請求済: 'good', 取消: 'critical' } } },
  { key: 'orderDate', title: '受注日', width: 120, editor: { type: 'date' }, editable: false },
  { key: 'dueDate', title: '納期', width: 120, editor: { type: 'date', strict: true }, validationMode: 'reject' },
  { key: 'amount', title: '金額', width: 120, align: 'right', editor: { type: 'number', min: 0, max: 1_000_000, integer: true }, validationMode: 'reject', valueFormatter: yen, filterType: 'number' },
  { key: 'urgent', title: '急ぎ', width: 70, editor: { type: 'checkbox' } },
  { key: 'tags', title: '札', width: 150, editor: { type: 'select', multiple: true, options: TAGS }, filterType: 'set', filterOptions: TAGS },
  { key: 'rep', title: '担当', width: 120, editor: { type: 'select', search: true, options: PEOPLE.map((p) => ({ value: String(p.id), label: `${p.name}(${p.id})` })) }, valueFormatter: ({ value }) => PEOPLE.find((p) => String(p.id) === value)?.name ?? '' },
  { key: 'note', title: '備考', width: 220, editor: { type: 'text', multiline: true } },
]

function useWide(px: number) {
  const [wide, set] = useState(() => matchMedia(`(min-width:${px}px)`).matches)
  useEffect(() => { const m = matchMedia(`(min-width:${px}px)`); const f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [px])
  return wide
}
const btn = 'rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:text-slate-100'

function Orders({ view }: { view: GridView }) {
  const ref = useRef<SpreadsheetGridHandle<Order>>(null)
  const [msg, setMsg] = useState('')
  useEffect(() => { app.grid = () => ref.current }, [])
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-3 py-1 text-xs text-slate-500 dark:text-slate-300">
        <button className={btn} onClick={() => ref.current?.refreshServerSide()}>取り直す</button><span role="status">{msg}</span>
      </div>
      <div className="min-h-0 flex-1">
        <Grid<Order>
          ref={ref} height="100%" theme="class" dataSource={dataSource} columns={ORDER_COLUMNS} rowKeyGetter={(r) => r.id} view={view}
          serverSideRefetch={flag('keep') ? 'keep' : 'skeleton'} enableRowSelection={flag('sel')} enableGlobalFilter showFilterChipBar
          {...(flag('validateRow') ? { validateRow: (r: Order) => (r.dueDate && r.dueDate < r.orderDate ? { dueDate: '納期は受注日より後にします' } : undefined) } : {})}
          {...(flag('page') ? { pagination: { pageSize: 20 } } : {})}
          cardView={{ title: 'customer', subtitle: ['no', 'dueDate'], value: 'amount', details: ['status'], cardHeight: 100, ...(flag('formgrid') ? { form: 'grid' as const } : {}) }}
          onServerSideWriteError={(e, { updates }) => { log.push({ t: 'writeError', v: { m: String(e), updates } }); setMsg(`保存できませんでした(${updates.length} 行)`) }}
          onServerSideLoadError={(e) => log.push({ t: 'loadError', v: String(e) })}
        />
      </div>
    </div>
  )
}

/** 自前のエディタ: 色を押して選ぶ */
function ColorEditor({ ctx }: { ctx: CellEditorContext<Line> }) {
  return (
    <div className="flex h-full w-full items-center gap-1 overflow-x-auto bg-white px-1 dark:bg-slate-800" role="radiogroup" aria-label="色">
      {COLORS.map((c, i) => (
        <button key={c} autoFocus={c === ctx.value || (i === 0 && !COLORS.includes(String(ctx.value)))} role="radio" aria-checked={c === ctx.value} data-color={c}
          className="h-6 min-w-6 rounded-full border px-1 text-xs aria-checked:ring-2 dark:text-white" onClick={() => ctx.commit(c, 'right')} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); ctx.cancel() } }}>{c}</button>
      ))}
    </div>
  )
}
/** 自前のエディタ: 入力欄(blur で確定) */
function RatingEditor({ ctx }: { ctx: CellEditorContext<Line> }) {
  const [v, set] = useState(Number(ctx.initialText) || 0)
  return (
    <label className="flex h-full w-full items-center gap-2 bg-white px-2 dark:bg-slate-800">
      <input autoFocus type="range" min={0} max={5} value={v} aria-label="評価" className="min-w-0 flex-1" onChange={(e) => set(Number(e.target.value))}
        onBlur={() => ctx.commit(v)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ctx.commit(v, 'down') } if (e.key === 'Escape') { e.stopPropagation(); ctx.cancel() } }} />
      <span className="text-sm dark:text-white">{v}</span>
    </label>
  )
}
const total = (l: Line) => (l.qty ?? 0) * (l.price ?? 0) - (l.discount ?? 0)
const PEOPLE_OPTIONS = PEOPLE.map((p) => ({ value: String(p.id), label: p.name }))

function lineColumns(group: boolean): GridColumn<Line>[] {
  return [
    ...(group ? [{ key: 'section', title: '区分', width: 100, rowGroup: true } as GridColumn<Line>] : [{ key: 'section', title: '区分', width: 100, editor: { type: 'select', options: ['本体', '付属品', '工事'].map((v) => ({ value: v, label: v })) } } as GridColumn<Line>]),
    { key: 'item', title: '品目', width: 180, filterType: 'text', validationMode: 'reject', validate: ({ value }) => (String(value ?? '').trim() ? true : '品目は必須です') },
    { key: 'qty', title: '数量', width: 90, align: 'right', editor: { type: 'number', min: 1, max: 999, integer: true }, validationMode: 'reject', filterType: 'number' },
    { key: 'price', title: '単価', width: 110, align: 'right', editor: { type: 'number', min: 0 }, validationMode: 'reject', valueFormatter: yen },
    { key: 'discount', title: '割引', width: 100, align: 'right', editor: { type: 'number', min: 0 }, validationMode: 'mark', valueFormatter: yen },
    { key: 'amount', title: '金額', width: 120, align: 'right', getValue: total, valueFormatter: yen, ...(group ? { aggFunc: 'sum' as const } : {}) },
    { key: 'orderDate', title: '受注日', width: 120, editor: { type: 'date' } },
    { key: 'dueDate', title: '納期', width: 120, editor: { type: 'date', strict: true }, validationMode: 'reject' },
    { key: 'owner', title: '担当', width: 120, editor: { type: 'select', options: PEOPLE_OPTIONS, clipboard: 'label' }, filterType: 'set', filterOptions: PEOPLE_OPTIONS,
      getValue: (r) => String(r.owner?.id ?? ''),
      setValue: (r, v) => { if (v === '' || v == null) return { ...r, owner: null }; const p = PEOPLE.find((x) => String(x.id) === v); return p ? { ...r, owner: p } : r },
      valueFormatter: ({ value }) => PEOPLE.find((p) => String(p.id) === value)?.name ?? '' },
    { key: 'ownerRaw', title: '前任', width: 120, renderCell: ({ row }) => <span>{row.ownerRaw?.name ?? ''}</span> },
    { key: 'color', title: '色', width: 200, editor: { type: 'custom', render: (ctx) => <ColorEditor ctx={ctx} /> } },
    { key: 'rating', title: '評価', width: 140, editor: { type: 'custom', render: (ctx) => <RatingEditor ctx={ctx} /> }, valueFormatter: ({ value }) => '★'.repeat(Number(value) || 0) },
    { key: 'type', title: '種類', width: 80, editor: { type: 'select', options: ['品', '作業', '有無', '日'].map((v) => ({ value: v, label: v })) } },
    { key: 'spec', title: '仕様', width: 140, editor: { type: 'text' }, editorForRow: (r) => (r.type === '作業' ? { type: 'number', min: 0 } : r.type === '有無' ? { type: 'checkbox' } : r.type === '日' ? { type: 'date' } : undefined) },
    { key: 'material', title: '材料', width: 180, editor: { type: 'select', search: true, options: MATERIALS, fillRow: (o) => ({ note: `材料 ${o.label}` }) }, valueFormatter: ({ value }) => MATERIALS.find((m) => m.value === value)?.label ?? '' },
    { key: 'tags', title: '札', width: 150, editor: { type: 'select', multiple: true, options: TAGS } },
    { key: 'checked', title: '確認', width: 70, editor: { type: 'checkbox' } },
    { key: 'note', title: '備考', width: 200, editor: { type: 'text', multiline: true } },
  ]
}
const validateLine = (r: Line) => {
  log.push({ t: 'validateRow', v: r.id })
  if (r.dueDate && r.orderDate && r.dueDate <= r.orderDate) return { dueDate: '納期は受注日より後にします' }
  if ((r.discount ?? 0) > (r.qty ?? 0) * (r.price ?? 0)) return { discount: '割引が金額を超えています' }
  if (r.item === '全体NG') return 'この明細は登録できません'
  return undefined
}
const FIELDS = [
  { title: '数と金額', columns: ['qty', 'price', 'discount', 'amount'] },
  { title: '日程と担当', columns: ['orderDate', 'dueDate', 'owner', 'ownerRaw'] },
  { title: '品', columns: ['item', 'type', 'spec', 'color', 'rating', 'material', 'tags', 'checked', 'note', 'section'] },
]

function Quotes({ view }: { view: GridView }) {
  const G = q.has('omit') ? TrialGrid : Grid
  const ref = useRef<SpreadsheetGridHandle<Line>>(null)
  const n = Number(q.get('n') ?? 120)
  const [rows, setRows] = useState<Line[]>(() => (flag('label') ? withLabels(makeLines(n)) : makeLines(n)))
  const [readOnly, setReadOnly] = useState(false)
  const [changes, setChanges] = useState(0)
  const [mounted, setMounted] = useState(true)
  const [locked, setLocked] = useState<string[]>([])
  const rowsRef = useRef(rows); rowsRef.current = rows
  const columns = useMemo(() => lineColumns(flag('group')), [])
  useEffect(() => { Object.assign(app, { grid: () => ref.current, rows: () => rowsRef.current, setRows, setReadOnly, setMounted, setLocked, makeLines }) }, [])
  const onRowsChange = useCallback((next: Line[]) => { log.push({ t: 'rows', v: next.length }); setRows(next) }, [])
  const save = async () => {
    const c: GridChanges<Line> | undefined = ref.current?.getChanges()
    await new Promise((r) => setTimeout(r, 300)); ref.current?.markChangesSaved(c); log.push({ t: 'save', v: c?.rows.length })
  }
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-3 py-1">
        <button className={btn} onClick={() => ref.current?.undo()}>元に戻す</button>
        <button className={btn} onClick={() => ref.current?.redo()}>やり直す</button>
        <button className={btn} onClick={() => void save()}>保存({changes})</button>
      </div>
      <div className="min-h-0 flex-1">
        {mounted && <G<Line>
          ref={ref} height="100%" theme="class" rows={rows} onRowsChange={onRowsChange} columns={columns} rowKeyGetter={(r) => r.id} view={view} readOnly={readOnly}
          enableGlobalFilter globalFilterMatch="both" trackChanges onChangesChange={(c) => setChanges(c.cellCount)} enableRowSelection={flag('sel')}
          {...(flag('novr') ? {} : { validateRow: validateLine })}
          {...(flag('roweditmode') ? { editMode: 'row' as const } : {})}
          canEditCell={(_r, _c, row, column) => !locked.includes(column.key) && !(row.id === 5)}
          {...(flag('label') ? { labelRow: { isLabelRow: (r: Line) => r.kind === 'label', getLabel: (r: Line) => r.item, sticky: true } } : {})}
          {...(flag('page') ? { pagination: { pageSize: 20 } } : {})}
          {...(flag('cls') ? { classNames: { root: 'rounded-xl border-2 border-indigo-400 font-serif', bodyRow: 'odd:bg-amber-50 dark:odd:bg-slate-700', bodyCell: 'text-rose-700 dark:text-rose-300', toolbar: 'bg-indigo-50 dark:bg-indigo-950', popover: 'shadow-2xl' } } : {})}
          cardView={{ title: 'item', subtitle: ['owner', 'dueDate', 'spec'], value: 'amount', ...(flag('nofields') ? {} : { fields: FIELDS }), ...(flag('formgrid') ? { form: 'grid' as const } : {}) }}
        />}
      </div>
    </div>
  )
}

export function App() {
  const wide = useWide(700)
  const [screen, setScreen] = useState(q.get('screen') ?? 'orders')
  const [forced, setForced] = useState<GridView | null>((q.get('view') as GridView | null) ?? null)
  const [dark, setDark] = useState(flag('dark'))
  useEffect(() => { document.documentElement.classList.toggle('dark', dark) }, [dark])
  const view: GridView = forced ?? (wide ? 'table' : 'cards')
  app.setView = setForced
  return (
    <div className="flex h-full flex-col bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      <header className="flex items-center gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-700">
        <h1 className="mr-auto text-base font-bold">{screen === 'orders' ? '受注の一覧' : '見積の明細'}</h1>
        <button className={btn} onClick={() => setScreen(screen === 'orders' ? 'quotes' : 'orders')}>{screen === 'orders' ? '見積へ' : '受注へ'}</button>
        <button className={btn} aria-pressed={view === 'cards'} onClick={() => setForced(view === 'cards' ? 'table' : 'cards')}>{view === 'cards' ? '表' : 'カード'}</button>
        <button className={btn} aria-label="ダーク" onClick={() => setDark(!dark)}>{dark ? '明' : '暗'}</button>
      </header>
      <main className="min-h-0 flex-1">{screen === 'ext' ? <Extreme /> : screen === 'orders' ? <Orders view={view} /> : <Quotes view={view} />}</main>
    </div>
  )
}