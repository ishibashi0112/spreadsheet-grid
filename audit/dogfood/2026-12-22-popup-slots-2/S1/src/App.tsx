import { useMemo, useState, type ReactNode } from 'react'
import {
  SpreadsheetGrid,
  type GridCellNote,
  type GridColumn,
  type GridContextMenuEntry,
  type GridContextMenuParams,
  type GridFindBarContext,
  type GridMenuActionItem,
  type GridMenuContext,
  type GridMenuItem,
  type GridNoteEditorContext,
} from '@ishibashi0112/spreadsheet-grid'
import { makeOrders, newOrder, type Order } from './data'

const dark = new URLSearchParams(location.search).has('dark')
if (dark) document.documentElement.classList.add('dark')

// ── メニュー(右クリックと列メニューで 1 つ) ──
const ICONS: Partial<Record<NonNullable<GridMenuActionItem['name']>, string>> = {
  cut: '✂', copy: '⧉', paste: '📋', insertRowAbove: '⤒', insertRowBelow: '⤓', deleteRows: '🗑', clearContents: '⌫',
  note: '✎', noteDelete: '✕', filterByValue: '⏷', sortAscending: '↑', sortDescending: '↓', filter: '⏷', autosize: '↔', autosizeAll: '⟷',
}

function MenuAction({ item }: { item: GridMenuActionItem }) {
  const choice = item.checked !== undefined
  return (
    <button
      type="button"
      role={choice ? 'menuitemradio' : 'menuitem'}
      aria-checked={choice ? item.checked : undefined}
      aria-keyshortcuts={item.shortcut}
      disabled={item.disabled}
      title={item.hint}
      data-app-item={item.name ?? item.id}
      onClick={() => item.select()}
      className={[
        'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none',
        'hover:bg-indigo-50 focus-visible:bg-indigo-100 disabled:opacity-40 dark:hover:bg-slate-700 dark:focus-visible:bg-slate-600',
        item.danger ? 'text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-slate-100',
      ].join(' ')}
    >
      <span aria-hidden="true" className="w-4 text-center text-slate-400">
        {choice ? (item.checked ? '●' : '○') : (item.icon ?? (item.name ? ICONS[item.name] : undefined))}
      </span>
      <span className="grow">{item.label}</span>
      {item.shortcut ? <kbd className="font-sans text-xs text-slate-400">{item.shortcut}</kbd> : null}
    </button>
  )
}

function renderItem(item: GridMenuItem): ReactNode {
  switch (item.kind) {
    case 'separator':
      return <hr key={item.id} className="my-1 border-slate-200 dark:border-slate-700" />
    case 'label':
      return <div key={item.id} className="px-2 pt-1 text-xs text-slate-500">{item.label}</div>
    case 'custom':
      return <div key={item.id} className="px-2 py-1" data-app-custom>{item.content}</div>
    case 'submenu':
      return (
        <div key={item.id} role="group" aria-label={item.label} className="my-1 rounded-md bg-slate-50 p-1 dark:bg-slate-800">
          <div className="px-1 text-xs text-slate-500">{item.label}</div>
          {item.items.map(renderItem)}
        </div>
      )
    default:
      return <MenuAction key={item.id} item={item} />
  }
}

const renderMenu = (ctx: GridMenuContext<Order>) => (
  <div className="min-w-56 p-1.5" data-app-menu={ctx.menu}>
    <div className="flex items-center justify-between px-2 pb-1 text-xs font-semibold text-slate-500" data-app-menu-title>
      <span>{ctx.menu === 'column' ? `列「${ctx.title}」` : `${ctx.params?.target.row ? `受注 ${ctx.params.target.row.id}` : ctx.title}`}</span>
      <button type="button" className="rounded px-1 hover:bg-slate-100 dark:hover:bg-slate-700" onClick={() => ctx.close()} data-app-menu-close>
        {ctx.texts.close}
      </button>
    </div>
    {ctx.items.map(renderItem)}
  </div>
)

// ── メモの画面 ──
const renderNoteEditor = (ctx: GridNoteEditorContext) => (
  <section className="w-72 p-3 text-sm text-slate-800 dark:text-slate-100" data-app-note>
    <h3 className="mb-2 flex items-baseline gap-2 font-semibold">
      <span>{ctx.texts.title}</span>
      <span className="text-xs font-normal text-slate-500">{ctx.cellLabel}</span>
    </h3>
    {ctx.input}
    <p className="mt-1 text-xs text-slate-500">{ctx.readOnly ? ctx.texts.readOnlyHint : ctx.texts.hint}</p>
    <footer className="mt-2 flex justify-end gap-2">
      {ctx.hasNote && !ctx.readOnly ? (
        <button type="button" className="mr-auto text-rose-600 dark:text-rose-400" onClick={() => ctx.remove()} data-app-note-remove>{ctx.texts.delete}</button>
      ) : null}
      <button type="button" className="rounded-md px-3 py-1 hover:bg-slate-100 dark:hover:bg-slate-700" onClick={() => ctx.cancel()} data-app-note-cancel>
        {ctx.texts.close}
      </button>
      {ctx.readOnly ? null : (
        <button type="button" className="rounded-md bg-indigo-600 px-3 py-1 text-white" onClick={() => ctx.save()} data-app-note-save>
          {ctx.texts.save}
        </button>
      )}
    </footer>
  </section>
)

// ── 検索バー ──
const renderFindBar = (ctx: GridFindBarContext) => {
  const btn = 'grid h-7 min-w-7 place-items-center rounded-md px-1.5 text-sm hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-slate-700'
  const replace = ctx.replace
  return (
    <div className="grid gap-1 p-1.5 text-slate-800 dark:text-slate-100" data-app-find>
      <div className="flex items-center gap-1">
        {replace ? (
          <button type="button" className={btn} aria-label={replace.texts.toggle} aria-expanded={replace.open} title={replace.texts.toggleHint} onClick={() => replace.toggle()} data-app-find-toggle>
            {replace.open ? '▾' : '▸'}
          </button>
        ) : null}
        {ctx.input}
        <span className="min-w-16 text-center text-xs tabular-nums text-slate-500" data-app-find-count>{ctx.countText}</span>
        <button type="button" className={btn} aria-label={ctx.texts.previous} title={ctx.texts.previousHint} onClick={() => ctx.prev()} data-app-find-prev>↑</button>
        <button type="button" className={btn} aria-label={ctx.texts.next} title={ctx.texts.nextHint} onClick={() => ctx.next()} data-app-find-next>↓</button>
        <button type="button" className={btn} aria-label={ctx.texts.close} title={ctx.texts.closeHint} onClick={() => ctx.close()} data-app-find-close>×</button>
      </div>
      {replace?.open ? (
        <div className="flex items-center gap-1 pl-8">
          {replace.input}
          <button type="button" className={btn} disabled={!replace.canReplace} onClick={() => replace.replace()} data-app-find-one>{replace.texts.replace}</button>
          <button type="button" className={btn} disabled={!replace.canReplace} onClick={() => replace.replaceAll()} data-app-find-all>{replace.texts.replaceAll}</button>
          <label className="flex items-center gap-1 text-xs whitespace-nowrap">
            <input type="checkbox" checked={replace.scope.enabled} onChange={(e) => replace.scope.set(e.currentTarget.checked)} data-app-find-scope />
            {replace.texts.inSelection}
          </label>
        </div>
      ) : null}
      {replace?.message ? <p className="pl-8 text-xs text-amber-700 dark:text-amber-300" data-app-find-message>{replace.message}</p> : null}
    </div>
  )
}

const STATUS = [
  { value: 'open', label: '受付' },
  { value: 'shipped', label: '出荷ずみ' },
  { value: 'hold', label: '保留' },
]

export function App() {
  const [rows, setRows] = useState(() => makeOrders(300))
  const [notes, setNotes] = useState<readonly GridCellNote[]>([{ rowKey: 2, columnKey: 'item', text: '色違いの確認中' }])
  const columns = useMemo<GridColumn<Order>[]>(
    () => [
      { key: 'id', title: 'No', width: 64, align: 'right', editable: false, pinned: 'left' },
      { key: 'customer', title: '取引先', width: 150, filterType: 'set' },
      { key: 'item', title: '品名', width: 150, filterType: 'text' },
      { key: 'qty', title: '数量', width: 90, align: 'right', editor: { type: 'number' }, filterType: 'number' },
      { key: 'price', title: '単価', width: 100, align: 'right', editor: { type: 'number' } },
      { key: 'status', title: '状態', width: 110, editor: { type: 'select', options: STATUS }, valueFormatter: ({ value }) => STATUS.find((s) => s.value === value)?.label ?? '' },
      { key: 'memo', title: '備考', width: 200 },
    ],
    [],
  )
  const getContextMenuItems = (params: GridContextMenuParams<Order>): GridContextMenuEntry[] => [
    ...params.defaultItems,
    'separator',
    {
      id: 'ship',
      label: '出荷ずみにする',
      icon: '🚚',
      disabled: params.target.row?.status === 'shipped',
      onSelect: () => setRows((prev) => prev.map((row) => (row.id === params.target.row?.id ? { ...row, status: 'shipped' } : row))),
    },
  ]
  return (
    <main className="mx-auto max-w-5xl p-6">
      <h1 className="mb-3 text-lg font-semibold">受注の表</h1>
      <SpreadsheetGrid
        className="order-grid"
        rows={rows}
        columns={columns}
        onRowsChange={setRows}
        rowKeyGetter={(row) => row.id}
        height={460}
        theme="class"
        enableColumnFilter
        find={{ replace: true }}
        enableContextMenu="standard"
        getContextMenuItems={getContextMenuItems}
        createRow={() => newOrder(Math.max(0, ...rows.map((row) => row.id)) + 1)}
        cellNotes={notes}
        onCellNotesChange={setNotes}
        renderMenu={renderMenu}
        renderNoteEditor={renderNoteEditor}
        renderFindBar={renderFindBar}
      />
      <output data-app-state hidden>{JSON.stringify({ rows: rows.length, notes, first: rows.slice(0, 6) })}</output>
    </main>
  )
}
