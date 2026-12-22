import { useMemo, useState, type ReactNode } from 'react'
import {
  SpreadsheetGrid,
  type GridCellNote,
  type GridColumn,
  type GridColumnGroup,
  type GridFindBarContext,
  type GridMenuContext,
  type GridMenuItem,
  type GridNoteEditorContext,
} from '@ishibashi0112/spreadsheet-grid/lazy'
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en'

const query = new URLSearchParams(location.search)
if (query.has('dark')) document.documentElement.classList.add('dark')
// ?review=1: notes are view-only (no onCellNotesChange)
const review = query.has('review')

type Ticket = { id: number; subject: string; owner: string; team: string; estimate: number; spent: number; state: string }

const makeTickets = (count: number): Ticket[] =>
  Array.from({ length: count }, (_, i) => ({
    id: 1000 + i,
    subject: ['Login fails on Safari', 'Export button is slow', 'Typo in invoice', 'Add dark mode', 'Broken link in footer'][i % 5],
    owner: ['Ana', 'Ben', 'Chris', 'Dee'][i % 4],
    team: ['Web', 'Billing', 'Platform'][i % 3],
    estimate: (i % 8) + 1,
    spent: i % 6,
    state: ['Open', 'In progress', 'Done'][i % 3],
  }))

function entry(item: GridMenuItem): ReactNode {
  if (item.kind === 'separator') return <div key={item.id} className="menu-sep" />
  if (item.kind === 'label') return <div key={item.id} className="menu-title">{item.label}</div>
  if (item.kind === 'custom') return <div key={item.id}>{item.content}</div>
  if (item.kind === 'submenu') {
    return (
      <div key={item.id} role="group" aria-label={item.label} title={item.hint}>
        <div className="menu-title">{item.label}</div>
        {item.items.map(entry)}
      </div>
    )
  }
  return (
    <button
      key={item.id}
      type="button"
      className={`menu-item${item.danger ? ' danger' : ''}`}
      role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
      aria-checked={item.checked}
      disabled={item.disabled}
      title={item.hint}
      data-app-item={item.name ?? item.id}
      onClick={() => item.select()}
    >
      {item.label}
      {item.shortcut ? <kbd>{item.shortcut}</kbd> : null}
    </button>
  )
}

const renderMenu = (ctx: GridMenuContext<Ticket>) => (
  <div className="menu" data-app-menu={ctx.menu}>
    <div className="menu-title" data-app-menu-title>{ctx.title}</div>
    {ctx.items.map(entry)}
  </div>
)

const renderNoteEditor = (ctx: GridNoteEditorContext) => (
  <div className="note" data-app-note>
    <strong>{ctx.texts.title} · {ctx.cellLabel}</strong>
    {ctx.input}
    <small>{ctx.readOnly ? ctx.texts.readOnlyHint : ctx.texts.hint}</small>
    <div className="note-actions">
      {ctx.hasNote && !ctx.readOnly ? <button type="button" onClick={() => ctx.remove()} data-app-note-remove>{ctx.texts.delete}</button> : null}
      <button type="button" onClick={() => ctx.cancel()} data-app-note-cancel>{ctx.texts.close}</button>
      {ctx.readOnly ? null : <button type="button" onClick={() => ctx.save()} data-app-note-save>{ctx.texts.save}</button>}
    </div>
  </div>
)

// find only (no replace on this table)
const renderFindBar = (ctx: GridFindBarContext) => (
  <div className="find" data-app-find>
    {ctx.input}
    <span data-app-find-count>{ctx.searching ? '…' : ctx.countText}</span>
    <button type="button" aria-label={ctx.texts.previous} onClick={() => ctx.prev()} data-app-find-prev>◀</button>
    <button type="button" aria-label={ctx.texts.next} onClick={() => ctx.next()} data-app-find-next>▶</button>
    <button type="button" onClick={() => ctx.close()} data-app-find-close>{ctx.texts.close}</button>
  </div>
)

const columnGroups: GridColumnGroup[] = [{ key: 'time', title: 'Time', children: ['estimate', 'spent'], collapsible: { keep: ['spent'] } }]

export function App() {
  const [rows, setRows] = useState(() => makeTickets(300))
  const [notes, setNotes] = useState<readonly GridCellNote[]>([{ rowKey: 1001, columnKey: 'subject', text: 'Waiting for the logs' }])
  const [columns, setColumns] = useState<GridColumn<Ticket>[]>(() => [
    { key: 'id', title: 'ID', width: 80, align: 'right', editable: false },
    { key: 'subject', title: 'Subject', width: 220, filterType: 'text' },
    { key: 'owner', title: 'Owner', width: 110, filterType: 'set' },
    { key: 'team', title: 'Team', width: 120, filterType: 'set', rowGroup: false },
    { key: 'estimate', title: 'Estimate', width: 100, align: 'right', editor: { type: 'number' } },
    { key: 'spent', title: 'Spent', width: 90, align: 'right', editor: { type: 'number' } },
    { key: 'state', title: 'State', width: 120 },
  ])
  const state = useMemo(() => JSON.stringify({ rows: rows.length, notes, first: rows.slice(0, 6) }), [rows, notes])
  return (
    <main className="app">
      <h1>Tickets</h1>
      <SpreadsheetGrid
        rows={rows}
        columns={columns}
        onRowsChange={setRows}
        onColumnsChange={setColumns}
        rowKeyGetter={(row) => row.id}
        height={460}
        theme="class"
        localeText={localeTextEn}
        enableColumnFilter
        columnGroups={columnGroups}
        find
        enableContextMenu="standard"
        createRow={() => ({ id: Math.max(...rows.map((row) => row.id)) + 1, subject: '', owner: '', team: '', estimate: 0, spent: 0, state: 'Open' })}
        cellNotes={notes}
        onCellNotesChange={review ? undefined : setNotes}
        renderMenu={renderMenu}
        renderNoteEditor={renderNoteEditor}
        renderFindBar={renderFindBar}
      />
      <output data-app-state hidden>{state}</output>
    </main>
  )
}
