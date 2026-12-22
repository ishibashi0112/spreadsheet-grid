import { Show, createSignal } from 'solid-js'
import { type } from 'arktype'
import { SpreadsheetGrid, type GridColumn, type GridFilterContext, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid-solid'
import { GridAskBar, createGridAgentTools, type GridAgentConfirmRequest, type GridAsk } from '@ishibashi0112/spreadsheet-grid-solid/ai'
import { findAiGaps } from '@ishibashi0112/spreadsheet-grid-solid/testing'
import { GRADE, makeChecks, type Check } from './data'

if (new URLSearchParams(location.search).has('dark')) document.documentElement.classList.add('dark')

// AI は「何時間以上」、条件の値は [下限, 上限]。形が違うので parse で直す。
const hoursInput = type({ atLeast: 'number >= 0' })

function HoursFilter(props: { ctx: GridFilterContext }) {
  const min = () => ((props.ctx.value as [number, number] | undefined) ?? [0, 9999])[0]
  return (
    <label class="range">
      {min()} 時間以上
      <input type="range" min="0" max="1000" step="100" value={min()} onInput={(e) => props.ctx.apply([Number(e.currentTarget.value), 9999])} />
    </label>
  )
}

export function App() {
  const [rows, setRows] = createSignal<Check[]>(makeChecks())
  const [pending, setPending] = createSignal<{ request: GridAgentConfirmRequest; resolve: (ok: boolean) => void } | null>(null)
  let grid: SpreadsheetGridHandle<Check> | undefined
  let box!: HTMLDivElement

  const finish = (ids: string[]) => setRows((now) => now.map((r) => (ids.includes(r.id) ? { ...r, done: true, grade: 0 as const } : r)))
  const columns: GridColumn<Check>[] = [
    { key: 'id', title: '番号', width: 90 },
    { key: 'machine', title: '設備', width: 120, editable: true },
    {
      key: 'spec', title: '仕様', width: 160, editable: true, valueFormatter: ({ value }) => { const s = value as Check['spec']; return `${s.kw} kW ${s.maker}` },
    },
    {
      key: 'grade', title: '判定', width: 100, renderCell: (ctx) => <span class={`badge ${['ok', 'warn', 'stop'][ctx.row.grade]}`}>{GRADE[ctx.row.grade]}</span>,
      ai: { read: (row) => GRADE[row.grade], hint: '正常 / 要注意 / 停止' },
    },
    {
      key: 'hours', title: '稼働', width: 110, align: 'right', valueFormatter: ({ value }) => `${value} 時間`,
      filterType: 'custom', renderFilter: (ctx) => <HoursFilter ctx={ctx} />,
      filterValueFormatter: (v) => `${(v as number[])[0]} 時間以上`,
      filterFn: (row, f) => { const [a, b] = (f as { value: [number, number] }).value; return row.hours >= a && row.hours <= b },
      ai: { filter: { description: '稼働の時間の下限', schema: hoursInput, parse: (v) => [(v as { atLeast: number }).atLeast, 9999] } },
    },
    {
      key: 'done', title: '点検', width: 130, getValue: () => '',
      renderCell: (ctx) => <Show when={!ctx.row.done} fallback="済み"><button type="button" onClick={() => finish([ctx.row.id])}>点検を済ませる</button></Show>,
      ai: { read: (row) => (row.done ? '済み' : '') },
    },
  ]
  const tools = createGridAgentTools<Check>({
    grid: () => grid ?? null, columns, name: 'machines', readRows: true, editCells: true,
    confirm: (request) => new Promise((resolve) => setPending({ request, resolve })),
    actions: [
      {
        name: 'finish_check', title: '点検を済ませる', description: '設備の点検を済みにし、判定を正常に戻す', available: (row) => !row.done || 'もう済んでいます',
        run: ({ rows: t }) => finish(t.map((r) => r.id)),
      },
      { name: 'new_month', title: '次の月の点検を始める', description: 'すべての設備の点検を未実施に戻す', target: 'table', run: () => { setRows((now) => now.map((r) => ({ ...r, done: false }))) } },
    ],
  })
  const ask: GridAsk = async () => ({ mode: 'replace', filters: [], sort: [], search: null, hide: [], show: [], customFilters: [{ column: 'hours', value: '{"atLeast":500}' }], unsupported: null })
  const answer = (ok: boolean) => { pending()?.resolve(ok); setPending(null) }
  Object.assign(window, { __tools: tools, __rows: rows, __gaps: () => findAiGaps(box, tools) })
  Object.defineProperty(window, '__rows', { get: rows, configurable: true })
  return (
    <main class="app">
      <h1>設備の点検</h1>
      <GridAskBar theme="class" grid={() => grid ?? null} columns={columns} ask={ask} />
      <div ref={box}>
        <SpreadsheetGrid
          ref={(h) => { grid = h ?? undefined }} rows={rows()} columns={columns} onRowsChange={(next) => setRows(next)} rowKeyGetter={(r) => r.id}
          height={420} theme="class" enableColumnFilter labelRow={{ isLabelRow: (r) => r.section !== undefined, getLabel: (r) => r.section ?? '' }}
        />
      </div>
      <Show when={pending()}>
        {(p) => (
          <div role="dialog" aria-label="AI からの操作の確認">
            <p data-summary>{p().request.summary}</p>
            <ul data-rows>{(p().request.rows ?? []).map((r) => <li>{Object.values(r).join(' / ')}</li>)}</ul>
            <button type="button" onClick={() => answer(true)}>行う</button>
            <button type="button" onClick={() => answer(false)}>やめる</button>
          </div>
        )}
      </Show>
    </main>
  )
}