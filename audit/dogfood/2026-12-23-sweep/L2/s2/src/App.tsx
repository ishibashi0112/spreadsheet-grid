import { For, Match, Show, Switch, createSignal } from 'solid-js'
import {
  SpreadsheetGrid,
  type GridCellNote,
  type GridColumn,
  type GridFindBarContext,
  type GridMenuActionItem,
  type GridMenuContext,
  type GridMenuItem,
  type GridMenuItemContext,
  type GridNoteEditorContext,
} from '@ishibashi0112/spreadsheet-grid-solid'
import { makeChecks, type Check } from './data'

if (new URLSearchParams(location.search).get('dark') === '1') document.documentElement.classList.add('dark')

const EDITS = new Set(['cut', 'paste', 'insertRowAbove', 'insertRowBelow', 'clearContents', 'note'])

// 右クリックのメニューは項目の中身だけ(ボタン・役割・動きはグリッド)。列メニューは下の renderMenu で描く。
const renderMenuItem = (item: GridMenuActionItem, ctx: GridMenuItemContext) => (
  <span class="app-item" data-app-cell-item={item.name ?? item.id} data-app-kind={ctx.menu}>
    <span class="app-item-dot" data-tone={item.danger ? 'danger' : item.name && EDITS.has(item.name) ? 'edit' : 'view'} aria-hidden="true" />
    <span>{item.label}</span>
    <Show when={item.shortcut}>
      <span class="app-item-key">{item.shortcut}</span>
    </Show>
  </span>
)

function ActionButton(props: { item: GridMenuActionItem }) {
  const choice = () => props.item.checked !== undefined
  return (
    <button
      type="button"
      role={choice() ? 'menuitemradio' : 'menuitem'}
      aria-checked={choice() ? (props.item.checked ? 'true' : 'false') : undefined}
      disabled={props.item.disabled}
      title={props.item.hint}
      data-app-item={props.item.name ?? props.item.id}
      onClick={() => props.item.select()}
    >
      {props.item.label}
    </button>
  )
}

function Entry(props: { item: GridMenuItem }) {
  return (
    <Switch>
      <Match when={props.item.kind === 'action' && props.item}>{(item) => <ActionButton item={item()} />}</Match>
      <Match when={props.item.kind === 'submenu' && props.item}>
        {(item) => (
          <div class="app-menu-pin" role="group" aria-label={item().label}>
            <For each={item().items}>{(child) => <Entry item={child} />}</For>
          </div>
        )}
      </Match>
      <Match when={props.item.kind === 'separator'}>
        <hr />
      </Match>
    </Switch>
  )
}

function ColumnMenu(props: { ctx: GridMenuContext<Check> }) {
  return (
    <div class="app-menu" data-app-menu="column">
      <h2 data-app-menu-title>{props.ctx.title} の列</h2>
      <For each={props.ctx.items}>{(item) => <Entry item={item} />}</For>
    </div>
  )
}

const renderMenu = (ctx: GridMenuContext<Check>) => (ctx.menu === 'column' ? <ColumnMenu ctx={ctx} /> : undefined)

const renderNoteEditor = (ctx: GridNoteEditorContext) => (
  <div class="app-note" data-app-note>
    <header>
      <span>{ctx.cellLabel}</span>
      <Show when={ctx.hasNote && !ctx.readOnly}>
        <button type="button" onClick={() => ctx.remove()} data-app-note-remove>
          {ctx.texts.delete}
        </button>
      </Show>
    </header>
    {ctx.input}
    <footer>
      <button type="button" onClick={() => ctx.cancel()} data-app-note-cancel>
        {ctx.texts.close}
      </button>
      <Show when={!ctx.readOnly}>
        <button type="button" class="primary" onClick={() => ctx.save()} data-app-note-save>
          {ctx.texts.save}
        </button>
      </Show>
    </footer>
  </div>
)

const renderFindBar = (ctx: GridFindBarContext) => (
  <div class="app-find" data-app-find>
    <div class="app-find-row">
      <Show when={ctx.replace}>
        {(replace) => (
          <button
            type="button"
            aria-label={replace().texts.toggle}
            aria-expanded={replace().open ? 'true' : 'false'}
            onClick={() => replace().toggle()}
            data-app-find-toggle
          >
            {replace().open ? '▾' : '▸'}
          </button>
        )}
      </Show>
      {ctx.input}
      <span data-app-find-count>{ctx.countText}</span>
      <button type="button" aria-label={ctx.texts.previous} onClick={() => ctx.prev()} data-app-find-prev>
        ↑
      </button>
      <button type="button" aria-label={ctx.texts.next} onClick={() => ctx.next()} data-app-find-next>
        ↓
      </button>
      <button type="button" aria-label={ctx.texts.close} onClick={() => ctx.close()} data-app-find-close>
        ×
      </button>
    </div>
    <Show when={ctx.replace?.open}>
      <div class="app-find-row">
        {ctx.replace?.input}
        <button type="button" disabled={!ctx.replace?.canReplace} onClick={() => ctx.replace?.replace()} data-app-find-one>
          {ctx.replace?.texts.replace}
        </button>
        <button type="button" disabled={!ctx.replace?.canReplace} onClick={() => ctx.replace?.replaceAll()} data-app-find-all>
          {ctx.replace?.texts.replaceAll}
        </button>
        <label>
          <input
            type="checkbox"
            checked={ctx.replace?.scope.enabled}
            onChange={(event) => {
              const wanted = event.currentTarget.checked
              event.currentTarget.checked = !wanted
              ctx.replace?.scope.set(wanted)
            }}
            data-app-find-scope
          />
          {ctx.replace?.texts.inSelection}
        </label>
      </div>
    </Show>
    <Show when={ctx.replace?.message}>
      <p data-app-find-message>{ctx.replace?.message}</p>
    </Show>
  </div>
)

const columns: GridColumn<Check>[] = [
  { key: 'id', title: 'No', width: 64, align: 'right', editable: false },
  { key: 'machine', title: '機械', width: 140, filterType: 'set' },
  { key: 'inspector', title: '点検者', width: 120, filterType: 'text' },
  { key: 'result', title: '結果', width: 110 },
  { key: 'hours', title: '稼働時間', width: 110, align: 'right', editor: { type: 'number' }, filterType: 'number' },
  { key: 'comment', title: 'コメント', width: 240 },
]

export function App() {
  const [rows, setRows] = createSignal(makeChecks(300))
  const [notes, setNotes] = createSignal<readonly GridCellNote[]>([{ rowKey: 2, columnKey: 'machine', text: '異音あり' }])
  return (
    <main class="app">
      <h1>点検の記録</h1>
      <SpreadsheetGrid
        rows={rows()}
        columns={columns}
        onRowsChange={(next) => setRows(next)}
        rowKeyGetter={(row) => row.id}
        height={460}
        theme="class"
        enableColumnFilter
        find={{ replace: true }}
        enableContextMenu="standard"
        createRow={() => ({ id: Math.max(0, ...rows().map((row) => row.id)) + 1, machine: '', inspector: '', result: '', hours: null, comment: '' })}
        cellNotes={notes()}
        onCellNotesChange={(next) => setNotes(next)}
        renderMenu={renderMenu}
        renderMenuItem={renderMenuItem}
        renderNoteEditor={renderNoteEditor}
        renderFindBar={renderFindBar}
      />
      <output data-app-state hidden>
        {JSON.stringify({ rows: rows().length, notes: notes(), first: rows().slice(0, 6) })}
      </output>
    </main>
  )
}
