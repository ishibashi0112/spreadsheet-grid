import { For, Show, createSignal } from 'solid-js'
import { SpreadsheetGrid, type GridColumn, type GridFilterContext, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid-solid'
import { makeChecks, type Check } from './data'

if (new URLSearchParams(location.search).has('dark')) document.documentElement.classList.add('dark')

// ── 機械: チェックの一覧。打ちかけにして自分のボタンで効かせる ──
function MachineFilter(props: { ctx: GridFilterContext }) {
  const picked = () => (props.ctx.draft ?? []) as string[]
  return (
    <div class="app-filter" data-app-filter="machine">
      <strong>{props.ctx.title}をえらぶ</strong>
      <Show when={props.ctx.options?.status === 'ready'} fallback={<p>読み込み中</p>}>
        <For each={props.ctx.options?.items ?? []}>
          {(option) => (
            <label>
              <input
                type="checkbox"
                checked={picked().includes(option.value)}
                onChange={(e) => props.ctx.setDraft(e.currentTarget.checked ? [...picked(), option.value] : picked().filter((v) => v !== option.value))}
                data-app-check={option.value}
              />
              {option.label}
            </label>
          )}
        </For>
      </Show>
      <div class="app-actions">
        <span data-app-picked>{picked().length} 件</span>
        <button type="button" onClick={() => { props.ctx.clear(); props.ctx.close() }} data-app-clear>{props.ctx.texts.clear}</button>
        <button type="button" class="primary" onClick={() => { props.ctx.apply(); props.ctx.close() }} data-app-apply>{props.ctx.texts.apply}</button>
      </div>
    </div>
  )
}

// ── 稼働時間: 動かすとすぐ効くスライダー ──
function HoursFilter(props: { ctx: GridFilterContext }) {
  const value = () => (props.ctx.value ?? 0) as number
  return (
    <div class="app-filter" data-app-filter="hours">
      <label>
        <input type="range" min="0" max="200" step="10" value={value()} onInput={(e) => (Number(e.currentTarget.value) > 0 ? props.ctx.apply(Number(e.currentTarget.value)) : props.ctx.clear())} data-app-slider />
        <output data-app-hours>{value()} 時間以上</output>
      </label>
    </div>
  )
}

// ── 評価: 星 ──
const StarsFilter = (props: { ctx: GridFilterContext }) => (
  <div class="app-filter app-stars" data-app-filter="stars">
    <For each={[1, 2, 3, 4, 5]}>
      {(n) => (
        <button
          type="button"
          aria-label={`星 ${n} 以上`}
          aria-pressed={((props.ctx.value ?? 0) as number) >= n ? 'true' : 'false'}
          onClick={() => (props.ctx.value === n ? props.ctx.clear() : props.ctx.apply(n))}
          data-app-star={n}
        >
          ★
        </button>
      )}
    </For>
  </div>
)

// ── 点検日: ブラウザの日付の欄 2 つと form ──
type Days = { from: string; to: string }
function DayFilter(props: { ctx: GridFilterContext }) {
  const days = () => (props.ctx.draft ?? { from: '', to: '' }) as Days
  return (
    <form
      class="app-filter"
      data-app-filter="day"
      onSubmit={(e) => {
        e.preventDefault()
        if (days().from || days().to) props.ctx.apply()
        else props.ctx.clear()
        props.ctx.close()
      }}
    >
      <label>から <input type="date" value={days().from} onInput={(e) => props.ctx.setDraft({ ...days(), from: e.currentTarget.value })} data-app-from /></label>
      <label>まで <input type="date" value={days().to} onInput={(e) => props.ctx.setDraft({ ...days(), to: e.currentTarget.value })} data-app-to /></label>
      <button type="submit" class="primary" data-app-apply>{props.ctx.texts.apply}</button>
    </form>
  )
}

const valueOf = <V,>(filter: unknown) => (filter as { value: V }).value
const columns: GridColumn<Check>[] = [
  { key: 'id', title: 'No', width: 64, align: 'right', editable: false },
  {
    key: 'machine', title: '機械', width: 140, filterType: 'custom', collectFilterOptions: true,
    filterFn: (row, filter) => valueOf<string[]>(filter).includes(row.machine),
    filterValueFormatter: (value) => (value as string[]).join('・'),
    renderFilter: (ctx) => <MachineFilter ctx={ctx} />,
  },
  { key: 'inspector', title: '点検者', width: 120, filterType: 'set' },
  {
    key: 'hours', title: '稼働時間', width: 120, align: 'right', editor: { type: 'number' }, filterType: 'custom',
    filterFn: (row, filter) => row.hours >= valueOf<number>(filter),
    filterValueFormatter: (value) => `${value} 時間以上`,
    renderFilter: (ctx) => <HoursFilter ctx={ctx} />,
  },
  {
    key: 'stars', title: '評価', width: 120, valueFormatter: ({ value }) => '★'.repeat(Number(value)), filterType: 'custom',
    filterFn: (row, filter) => row.stars >= valueOf<number>(filter),
    filterValueFormatter: (value) => `★${value} 以上`,
    renderFilter: (ctx) => <StarsFilter ctx={ctx} />,
  },
  {
    key: 'day', title: '点検日', width: 130, filterType: 'custom',
    filterFn: (row, filter) => { const { from, to } = valueOf<Days>(filter); return (!from || row.day >= from) && (!to || row.day <= to) },
    filterValueFormatter: (value) => { const { from, to } = value as Days; return `${from}〜${to}` },
    renderFilter: (ctx) => <DayFilter ctx={ctx} />,
  },
  { key: 'comment', title: 'コメント', width: 200 },
]

export function App() {
  const [rows, setRows] = createSignal(makeChecks(300))
  const [state, setState] = createSignal('')
  const [calls, setCalls] = createSignal(0)
  let grid: SpreadsheetGridHandle<Check> | undefined
  const refresh = () => setState(JSON.stringify({ ...grid?.getRowCounts(), filters: grid?.getState().filters.columnFilters }))
  return (
    <main class="app">
      <h1>点検の記録</h1>
      <SpreadsheetGrid
        ref={(handle) => { grid = handle ?? undefined }}
        rows={rows()}
        columns={columns}
        onRowsChange={(next) => setRows(next)}
        rowKeyGetter={(row) => row.id}
        height={460}
        theme="class"
        headerFilters
        onFiltersChange={() => { setCalls((n) => n + 1); window.setTimeout(refresh, 100) }}
      />
      <output data-app-state data-calls={calls()} hidden>{state()}</output>
    </main>
  )
}