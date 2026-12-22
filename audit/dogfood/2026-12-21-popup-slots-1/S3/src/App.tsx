// 実アプリでの確かめ S3(2.3.0 のポップアップの差し替え口の 1 回目): 英語の出荷表を /lazy 入口で作る。
//   renderCalendar は列フィルターの日付の欄(where = 'filter'。ボタンは Tab で届く)と、date / datetime のエディタ
//   (where = 'editor'。tabIndex -1)の両方に効く。文言と曜日は localeTextEn から ctx.texts / ctx.weekdays で届く。
//   候補の行は renderOption(運送会社のロゴの代わりの色の印)。後から読む機能(日時のエディタなど)を使う。
import { useMemo, useState } from 'react'
import {
  SpreadsheetGrid,
  type GridCalendarContext,
  type GridColumn,
  type GridOptionContext,
} from '@ishibashi0112/spreadsheet-grid/lazy'
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en'

type Shipment = {
  id: number
  sku: string
  carrier: string
  shipped: string | null
  eta: string | null
  pickup: string | null
}

const CARRIERS = [
  { value: 'north', label: 'Northwind', description: 'Ground', data: { color: '#2563eb' } },
  { value: 'swift', label: 'Swift Air', description: 'Air', data: { color: '#db2777' } },
  { value: 'harbor', label: 'Harbor Line', description: 'Sea', data: { color: '#0d9488' } },
]

const pad = (n: number) => String(n).padStart(2, '0')
const makeRows = (n: number): Shipment[] =>
  Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    sku: `SKU-${1000 + i}`,
    carrier: CARRIERS[i % 3].value,
    shipped: i % 6 === 5 ? null : `2026-12-${pad(1 + (i % 28))}`,
    eta: `2027-01-${pad(1 + (i % 28))}T${pad(8 + (i % 10))}:00`,
    pickup: `2026-12-${pad(1 + ((i * 3) % 28))}`,
  }))

if (new URLSearchParams(location.search).get('dark') === '1') document.documentElement.classList.add('dark')

function renderCalendar(ctx: GridCalendarContext) {
  const tab = ctx.focusable ? 0 : -1
  const cells = ctx.view === 'months' ? ctx.months : ctx.years
  return (
    <div className="cal" data-app-calendar={ctx.where}>
      <div className="cal-head">
        <button type="button" tabIndex={tab} aria-label={ctx.texts.previous} onClick={() => ctx.navigate(-1)}>
          ◀
        </button>
        <button type="button" tabIndex={tab} className="cal-title" aria-label={ctx.texts.changeView} onClick={ctx.drillUp} data-app-title>
          {ctx.title}
        </button>
        <button type="button" tabIndex={tab} aria-label={ctx.texts.next} onClick={() => ctx.navigate(1)}>
          ▶
        </button>
      </div>
      {ctx.view === 'days' ? (
        <div className="cal-grid">
          {ctx.weekdays.map((w) => (
            <span key={w} className="cal-wd" data-app-weekday>
              {w}
            </span>
          ))}
          {ctx.days.map((day) => (
            <button
              key={day.key}
              type="button"
              tabIndex={tab}
              aria-label={day.label}
              aria-pressed={day.selected}
              data-app-day={day.key}
              className={['cal-day', day.inMonth ? '' : 'is-out', day.today ? 'is-today' : '', day.selected ? 'is-selected' : ''].join(' ')}
              onClick={() => ctx.chooseDay(day.key)}
            >
              {day.day}
            </button>
          ))}
        </div>
      ) : (
        <div className="cal-cells">
          {ctx.view === 'years' ? (
            <button type="button" tabIndex={tab} className="cal-back" onClick={ctx.drillDown} data-app-back>
              {ctx.texts.back}
            </button>
          ) : null}
          {cells.map((cell) => (
            <button
              key={cell.value}
              type="button"
              tabIndex={tab}
              aria-pressed={cell.selected}
              data-app-cell={cell.value}
              className={cell.selected ? 'is-selected' : ''}
              onClick={() => (ctx.view === 'months' ? ctx.chooseMonth(cell.value) : ctx.chooseYear(cell.value))}
            >
              {cell.label}
            </button>
          ))}
        </div>
      )}
      <div className="cal-foot">
        <button type="button" tabIndex={tab} onClick={ctx.chooseToday} data-app-today>
          {ctx.texts.today}
        </button>
        <button type="button" tabIndex={tab} onClick={ctx.clear} data-app-clear>
          {ctx.texts.clear}
        </button>
      </div>
    </div>
  )
}

function renderOption(ctx: GridOptionContext) {
  const color = (ctx.option.data as { color: string }).color
  return (
    <span className="opt" data-app-option="carrier">
      <span className="opt-mark" style={{ background: color }} />
      <span>{ctx.option.label}</span>
      <span className="opt-sub">{ctx.option.description}</span>
    </span>
  )
}

export function App() {
  const [rows, setRows] = useState(() => makeRows(120))
  const columns = useMemo<GridColumn<Shipment>[]>(
    () => [
      { key: 'id', title: '#', width: 56, align: 'right', editable: false },
      { key: 'sku', title: 'SKU', width: 110 },
      {
        key: 'carrier',
        title: 'Carrier',
        width: 140,
        editor: { type: 'select', options: CARRIERS },
        valueFormatter: ({ value }) => CARRIERS.find((c) => c.value === value)?.label ?? String(value ?? ''),
        filterType: 'set',
      },
      { key: 'shipped', title: 'Shipped', width: 130, editor: { type: 'date', picker: 'calendar' }, filterType: 'dateSet' },
      { key: 'eta', title: 'ETA', width: 170, editor: { type: 'datetime', timeInput: true }, filterType: 'dateSet' },
      { key: 'pickup', title: 'Pickup', width: 130, editor: { type: 'date', picker: 'calendar' } },
    ],
    [],
  )
  return (
    <main className="app">
      <h1>Shipments</h1>
      <SpreadsheetGrid
        rows={rows}
        onRowsChange={setRows}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        localeText={localeTextEn}
        theme="class"
        height={440}
        enableColumnFilter
        renderCalendar={renderCalendar}
        renderOption={renderOption}
      />
      <button type="button" className="after" data-app-after>
        After the grid
      </button>
    </main>
  )
}