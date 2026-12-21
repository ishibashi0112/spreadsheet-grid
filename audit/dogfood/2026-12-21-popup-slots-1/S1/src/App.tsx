import { useMemo, useState } from 'react'
import {
  SpreadsheetGrid,
  type GridCalendarContext,
  type GridColumn,
  type GridOptionContext,
} from '@ishibashi0112/spreadsheet-grid'
import { HOLIDAYS, ROOMS, STATUSES, makeBookings, type Booking } from './data'

const dark = new URLSearchParams(location.search).has('dark')
if (dark) document.documentElement.classList.add('dark')

// カレンダーの中身を Tailwind で描く(枠・位置・開け閉め・キーはグリッド)
function renderCalendar(ctx: GridCalendarContext) {
  const tab = ctx.focusable ? 0 : -1
  const navBtn =
    'grid size-8 place-items-center rounded-md text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700'
  return (
    <div className="w-64 p-2 text-sm text-slate-800 dark:text-slate-100" data-app-calendar={ctx.where}>
      <div className="mb-1 flex items-center justify-between">
        <button type="button" tabIndex={tab} className={navBtn} aria-label={ctx.texts.previous} onClick={() => ctx.navigate(-1)}>
          ‹
        </button>
        <button
          type="button"
          tabIndex={tab}
          className="rounded-md px-2 py-1 font-semibold hover:bg-slate-100 dark:hover:bg-slate-700"
          aria-label={ctx.texts.changeView}
          onClick={ctx.drillUp}
          data-app-title
        >
          {ctx.title}
        </button>
        <button type="button" tabIndex={tab} className={navBtn} aria-label={ctx.texts.next} onClick={() => ctx.navigate(1)}>
          ›
        </button>
      </div>
      {ctx.view === 'days' ? (
        <div className="grid grid-cols-7 gap-0.5 text-center">
          {ctx.weekdays.map((w, i) => (
            <div key={w} className={`py-1 text-xs ${i === 0 ? 'text-rose-600' : i === 6 ? 'text-sky-600' : 'text-slate-500'}`}>
              {w}
            </div>
          ))}
          {ctx.days.map((day, i) => {
            const holiday = HOLIDAYS.has(day.key)
            const sunday = i % 7 === 0
            return (
              <button
                key={day.key}
                type="button"
                tabIndex={tab}
                aria-label={holiday ? `${day.label}(祝日)` : day.label}
                aria-pressed={day.selected}
                data-app-day={day.key}
                onClick={() => ctx.chooseDay(day.key)}
                className={[
                  'relative h-8 rounded-md tabular-nums',
                  day.selected
                    ? 'bg-teal-600 font-semibold text-white'
                    : 'hover:bg-teal-50 dark:hover:bg-slate-700',
                  !day.inMonth && !day.selected ? 'opacity-40' : '',
                  (holiday || sunday) && !day.selected ? 'text-rose-600 dark:text-rose-400' : '',
                  day.today && !day.selected ? 'ring-1 ring-teal-500' : '',
                ].join(' ')}
              >
                {day.day}
                {holiday ? <span className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-rose-500" /> : null}
              </button>
            )
          })}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1">
          {(ctx.view === 'months' ? ctx.months : ctx.years).map((cell) => (
            <button
              key={cell.value}
              type="button"
              tabIndex={tab}
              aria-pressed={cell.selected}
              data-app-cell={cell.value}
              onClick={() => (ctx.view === 'months' ? ctx.chooseMonth(cell.value) : ctx.chooseYear(cell.value))}
              className={`h-10 rounded-md ${cell.selected ? 'bg-teal-600 text-white' : 'hover:bg-teal-50 dark:hover:bg-slate-700'}`}
            >
              {cell.label}
            </button>
          ))}
        </div>
      )}
      <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 dark:border-slate-700">
        <button type="button" tabIndex={tab} className="rounded-md px-2 py-1 text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-slate-700" onClick={ctx.chooseToday} data-app-today>
          {ctx.texts.today}
        </button>
        <button type="button" tabIndex={tab} className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700" onClick={ctx.clear} data-app-clear>
          {ctx.texts.clear}
        </button>
      </div>
    </div>
  )
}

// 候補の行の中身(行の箱・ハイライト・高さはグリッド)
function renderOption(ctx: GridOptionContext) {
  if (ctx.list === 'time') {
    const hour = Number(ctx.option.value.slice(0, 2))
    return (
      <span className="flex w-full items-center justify-between gap-2" data-app-option="time">
        <span className="tabular-nums">{ctx.option.label}</span>
        <span className="text-[11px] text-slate-500">{hour < 12 ? '午前' : '午後'}</span>
      </span>
    )
  }
  if (ctx.columnKey === 'room') {
    const room = ctx.option.data as { color: string; floor: number }
    return (
      <span className="flex w-full items-center gap-2" data-app-option="room">
        <span className="size-3 shrink-0 rounded-sm" style={{ background: room.color }} />
        <span className="font-medium">{ctx.option.label}</span>
        <span className="ml-auto text-xs text-slate-500">{ctx.option.description}</span>
        {ctx.selected ? <span aria-hidden="true" className="text-teal-600">✓</span> : null}
      </span>
    )
  }
  const tone = (ctx.option.data as { tone: string }).tone
  return (
    <span className="flex w-full items-center" data-app-option="status">
      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{ctx.option.label}</span>
      {ctx.active ? <span className="ml-auto text-[11px] text-slate-400">Enter で選ぶ</span> : null}
    </span>
  )
}

export function App() {
  const [rows, setRows] = useState(() => makeBookings(200))
  const columns = useMemo<GridColumn<Booking>[]>(
    () => [
      { key: 'id', title: 'ID', width: 64, align: 'right', editable: false },
      { key: 'title', title: '件名', width: 180 },
      {
        key: 'room',
        title: '会議室',
        width: 120,
        editor: { type: 'select', options: ROOMS },
        valueFormatter: ({ value }) => ROOMS.find((r) => r.value === value)?.label ?? String(value ?? ''),
      },
      { key: 'date', title: '日付', width: 130, editor: { type: 'date' }, filterType: 'dateSet' },
      { key: 'start', title: '開始', width: 170, editor: { type: 'datetime', step: 30 } },
      { key: 'slot', title: '枠', width: 100, editor: { type: 'time', picker: 'list', step: 30 } },
      {
        key: 'status',
        title: '状態',
        width: 120,
        editor: { type: 'select', options: STATUSES },
        valueFormatter: ({ value }) => STATUSES.find((s) => s.value === value)?.label ?? String(value ?? ''),
      },
    ],
    [],
  )
  return (
    <main className="min-h-screen bg-white p-6 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      <h1 className="mb-3 text-lg font-semibold">会議室の予約</h1>
      <div className="booking-grid overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
        <SpreadsheetGrid
          rows={rows}
          onRowsChange={setRows}
          columns={columns}
          rowKeyGetter={(row) => row.id}
          theme="class"
          height={480}
          enableColumnFilter
          renderCalendar={renderCalendar}
          renderOption={renderOption}
          optionHeight={36}
        />
      </div>
      <button type="button" className="mt-3 rounded border px-2 py-1 text-sm" data-app-after>
        グリッドの後ろ
      </button>
    </main>
  )
}