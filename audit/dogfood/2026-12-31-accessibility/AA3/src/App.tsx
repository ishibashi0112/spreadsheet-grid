// AA3 会議室の予約(React 18.3・/lite・見た目なしの CSS・自分で描いた部品)。サイトのガイドと API リファレンスだけを見て書いた。
//   アプリが受け持つ所(描いた部品の名前・役割・濃さ・大きさ)だけを書き、キー・フォーカス・開閉・読み上げの知らせはグリッドに任せる。
import { useRef, useState } from 'react'
import {
  createSpreadsheetGrid,
  standardFeatures,
  contextMenuFeature,
  standardContextMenuFeature,
  cellNotesFeature,
  dateTimeEditorsFeature,
  findFeature,
  columnReorderFeature,
  type GridCalendarContext,
  type GridCellNote,
  type GridColumn,
  type GridFindBarContext,
  type GridMenuActionItem,
  type GridMenuContext,
  type GridNoteEditorContext,
  type GridOptionContext,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid/lite'
import '@ishibashi0112/spreadsheet-grid/style.base.css'

const Grid = createSpreadsheetGrid({
  features: { ...standardFeatures, contextMenu: contextMenuFeature, standardContextMenu: standardContextMenuFeature, cellNotes: cellNotesFeature, dateTimeEditors: dateTimeEditorsFeature, find: findFeature, columnReorder: columnReorderFeature },
})

export type Booking = { id: number; room: string; person: string; day: string; seats: number }
const ROOMS = [
  { value: '青', label: '青の部屋', data: { seats: 6, color: '#1c5fc2' } },
  { value: '緑', label: '緑の部屋', data: { seats: 12, color: '#1f7a45' } },
  { value: '橙', label: '橙の部屋', data: { seats: 30, color: '#a34a00' } },
]
const PEOPLE = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺']
const make = (): Booking[] => Array.from({ length: 60 }, (_, i) => ({ id: i + 1, room: ROOMS[i % 3]!.value, person: PEOPLE[i % 6]!, day: `2027-02-${String(1 + (i % 28)).padStart(2, '0')}`, seats: 2 + ((i * 5) % 20) }))

const menuButton = (item: GridMenuActionItem) => (
  <button key={item.id} type="button" className="item" role={item.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={item.checked} disabled={item.disabled} onClick={() => item.select()}>
    <span>{item.checked ? '✓ ' : ''}{item.label}</span>
    {item.shortcut ? <kbd>{item.shortcut}</kbd> : null}
  </button>
)
const renderMenu = (ctx: GridMenuContext<Booking>) => (
  <div className="menu">
    {ctx.items.map((item) => {
      switch (item.kind) {
        case 'separator': return <hr key={item.id} />
        case 'label': return <div key={item.id} className="menu-label">{item.label}</div>
        case 'custom': return <div key={item.id}>{item.content}</div>
        case 'submenu': return <div key={item.id} role="group" aria-label={item.label} className="row">{item.items.map((sub) => (sub.kind === 'action' ? menuButton(sub) : null))}</div>
        default: return menuButton(item)
      }
    })}
  </div>
)
const renderCalendar = (ctx: GridCalendarContext) => {
  const tab = ctx.focusable ? 0 : -1
  return (
    <div className="cal">
      <div className="row">
        <button type="button" tabIndex={tab} aria-label={ctx.texts.previous} onClick={() => ctx.navigate(-1)}>‹</button>
        <button type="button" tabIndex={tab} aria-label={`${ctx.title} ${ctx.texts.changeView}`} onClick={ctx.drillUp}>{ctx.title}</button>
        <button type="button" tabIndex={tab} aria-label={ctx.texts.next} onClick={() => ctx.navigate(1)}>›</button>
      </div>
      <div className={ctx.view === 'days' ? 'days' : 'cells'}>
        {ctx.view === 'days'
          ? ctx.days.map((day) => (
              <button key={day.key} type="button" tabIndex={tab} aria-label={day.label} aria-pressed={day.selected} className={day.inMonth ? '' : 'outside'} onClick={() => ctx.chooseDay(day.key)}>{day.day}</button>
            ))
          : (ctx.view === 'months' ? ctx.months : ctx.years).map((cell) => (
              <button key={cell.value} type="button" tabIndex={tab} aria-pressed={cell.selected} onClick={() => (ctx.view === 'months' ? ctx.chooseMonth(cell.value) : ctx.chooseYear(cell.value))}>{cell.label}</button>
            ))}
      </div>
    </div>
  )
}
const renderOption = (ctx: GridOptionContext) => {
  if (ctx.list === 'time') return ctx.option.label
  const room = ctx.option.data as { seats: number; color: string } | undefined
  return <span className="room"><span aria-hidden="true" className="swatch" style={{ background: room?.color }} />{ctx.option.label}<small>{room?.seats} 席</small></span>
}
const renderNoteEditor = (ctx: GridNoteEditorContext) => (
  <div className="note">
    <strong>{ctx.texts.title}</strong> {ctx.cellLabel}
    {ctx.input}
    <div className="row">
      {ctx.hasNote && !ctx.readOnly ? <button type="button" onClick={() => ctx.remove()}>{ctx.texts.delete}</button> : null}
      <button type="button" onClick={() => ctx.cancel()}>{ctx.texts.close}</button>
      {ctx.readOnly ? null : <button type="button" onClick={() => ctx.save()}>{ctx.texts.save}</button>}
    </div>
  </div>
)
const renderFindBar = (ctx: GridFindBarContext) => (
  <div className="row find">
    {ctx.input}
    <span>{ctx.countText}</span>
    <button type="button" aria-label={ctx.texts.previous} onClick={() => ctx.prev()}>↑</button>
    <button type="button" aria-label={ctx.texts.next} onClick={() => ctx.next()}>↓</button>
    <button type="button" aria-label={ctx.texts.close} onClick={() => ctx.close()}>×</button>
  </div>
)
const initialColumns: GridColumn<Booking>[] = [
  { key: 'day', title: '日付', width: 130, editable: true, editor: { type: 'date', picker: 'calendar' }, filterType: 'dateSet' },
  {
    key: 'room', title: '部屋', width: 130, editable: true, editor: { type: 'select', options: ROOMS }, filterType: 'custom', collectFilterOptions: true,
    filterFn: (row, filter) => (filter as { value: string[] }).value.includes(row.room),
    filterValueFormatter: (value) => (value as string[]).join('・'),
    renderFilter: (ctx) => {
      const selected = (ctx.value ?? []) as string[]
      return (
        <div role="group" aria-label={`${ctx.title} で絞り込む`} className="row chips">
          {ctx.options?.items.map((option) => {
            const on = selected.includes(option.value)
            const next = on ? selected.filter((v) => v !== option.value) : [...selected, option.value]
            return <button key={option.value} type="button" aria-pressed={on} onClick={() => (next.length > 0 ? ctx.apply(next) : ctx.clear())}>{on ? '✓ ' : ''}{option.label}</button>
          })}
        </div>
      )
    },
  },
  { key: 'person', title: '予約した人', width: 140, editable: true, filterType: 'text' },
  { key: 'seats', title: '人数', width: 90, align: 'right', editable: true, editor: { type: 'number', min: 1, integer: true }, filterType: 'number' },
]

export function App() {
  const ref = useRef<SpreadsheetGridHandle<Booking>>(null)
  const [rows, setRows] = useState(make)
  const [columns, setColumns] = useState(initialColumns)
  const [notes, setNotes] = useState<readonly GridCellNote[]>([])
  ;(window as unknown as { rows: Booking[] }).rows = rows
  ;(window as unknown as { notes: readonly GridCellNote[] }).notes = notes
  return (
    <main>
      <h1>会議室の予約</h1>
      <button type="button" onClick={() => ref.current?.focus()}>表へ移る</button>
      <Grid
        ref={ref}
        ariaLabel="会議室の予約"
        rows={rows}
        onRowsChange={setRows}
        columns={columns}
        onColumnsChange={setColumns}
        rowKeyGetter={(row) => row.id}
        height={420}
        enableContextMenu="standard"
        cellNotes={notes}
        onCellNotesChange={setNotes}
        find
        renderMenu={renderMenu}
        renderCalendar={renderCalendar}
        renderOption={renderOption}
        renderNoteEditor={renderNoteEditor}
        renderFindBar={renderFindBar}
        optionHeight={32}
        classNames={{ headerCell: 'head', bodyCell: 'cell' }}
      />
      <button type="button">次の画面へ</button>
    </main>
  )
}