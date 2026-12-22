// 実アプリでの確かめ S2(2.3.0 のポップアップの差し替え口の 1 回目・Solid 版): 取引先の連絡予定。
//   検索つきの select(loadOptions でサーバーの代わりから取る)の候補を renderOption で描き、打った文字に当たった所
//   (ctx.match)を太字にする。複数選択(タグ)と時刻の一覧も同じ renderOption で描き、日付は renderCalendarDay で
//   日のマスの中身だけを替える(締め切りの多い日に点)。optionHeight で候補の行を 40px に。
import { createSignal } from 'solid-js'
import {
  SpreadsheetGrid,
  type GridCalendarDay,
  type GridCalendarDayContext,
  type GridColumn,
  type GridOptionContext,
} from '@ishibashi0112/spreadsheet-grid-solid'
import { BUSY_DAYS, COMPANIES, TAGS, fetchCompanies, makeContacts, type Contact } from './data'

// 当たった所を <b> で囲む(範囲は [始め, 終わり))
function Marked(props: { text: string; range: readonly [number, number] | null | undefined }) {
  return (
    <>
      {props.range ? (
        <>
          {props.text.slice(0, props.range[0])}
          <b class="app-hit">{props.text.slice(props.range[0], props.range[1])}</b>
          {props.text.slice(props.range[1])}
        </>
      ) : (
        props.text
      )}
    </>
  )
}

// 候補の行の中身。ctx の項目は getter なので JSX の中で読む
function OptionView(props: { ctx: GridOptionContext }) {
  const ctx = props.ctx
  return (
    <>
      {ctx.list === 'time' ? (
        <span class="app-opt app-opt--time" data-app-option="time">
          <span class="app-time">{ctx.option.label}</span>
          <span class="app-sub">{Number(ctx.option.value.slice(0, 2)) < 12 ? '午前' : '午後'}</span>
        </span>
      ) : ctx.list === 'multiSelect' ? (
        <span class="app-opt" data-app-option="tag">
          <span class="app-check" aria-hidden="true">
            {ctx.selected ? '☑' : '☐'}
          </span>
          <span class="app-dot" style={{ background: (ctx.option.data as { color: string }).color }} />
          <span>{ctx.option.label}</span>
        </span>
      ) : (
        <span class="app-opt app-opt--company" data-app-option="company" data-app-active={ctx.active ? 'true' : 'false'}>
          <span class="app-name">
            <Marked text={ctx.option.label} range={ctx.match?.label} />
          </span>
          <span class="app-sub">
            <Marked text={String(ctx.option.description ?? '')} range={ctx.match?.description} />
          </span>
        </span>
      )}
    </>
  )
}

const renderOption = (ctx: GridOptionContext) => <OptionView ctx={ctx} />

// 日のマスの中身だけ(ボタン・選んだ印・キーはグリッド)
const renderCalendarDay = (day: GridCalendarDay, ctx: GridCalendarDayContext) => (
  <span class="app-day" data-app-day={day.key} data-app-where={ctx.where}>
    {day.day}
    {BUSY_DAYS.has(day.key) ? <span class="app-busy" aria-hidden="true" /> : null}
  </span>
)

if (new URLSearchParams(location.search).get('dark') === '1') document.documentElement.classList.add('dark')

const labelOf = (options: readonly { value: string; label: string }[], value: unknown) =>
  options.find((o) => o.value === value)?.label ?? String(value ?? '')

const columns: GridColumn<Contact>[] = [
  { key: 'id', title: 'No', width: 56, align: 'right', editable: false },
  { key: 'person', title: '担当者', width: 120 },
  {
    key: 'company',
    title: '取引先',
    width: 160,
    editor: {
      type: 'select',
      options: COMPANIES,
      search: true,
      loadOptions: ({ query, signal }) => fetchCompanies(query, signal),
    },
    valueFormatter: ({ value }) => labelOf(COMPANIES, value),
  },
  {
    key: 'tags',
    title: 'タグ',
    width: 180,
    editor: { type: 'select', options: TAGS, multiple: true },
  },
  { key: 'callAt', title: '連絡', width: 90, editor: { type: 'time', picker: 'list', step: 15 } },
  { key: 'due', title: '締め切り', width: 130, editor: { type: 'date', picker: 'calendar' }, filterType: 'dateSet' },
  { key: 'memo', title: 'メモ', width: 160 },
]

export function App() {
  const [rows, setRows] = createSignal(makeContacts(300))
  return (
    <main class="app">
      <h1>取引先の連絡予定</h1>
      <SpreadsheetGrid
        rows={rows()}
        columns={columns}
        onRowsChange={(next) => setRows(next)}
        rowKeyGetter={(row) => row.id}
        height={460}
        theme="class"
        enableColumnFilter
        renderOption={renderOption}
        renderCalendarDay={renderCalendarDay}
        optionHeight={40}
      />
      <button type="button" class="app-after" data-app-after>
        グリッドの後ろ
      </button>
    </main>
  )
}