import { Show, createSignal } from 'solid-js'
import { SpreadsheetGrid, type GridCellNote, type GridChanges, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid-solid'
import { createGridAgentTools, type GridAgentConfirmRequest } from '@ishibashi0112/spreadsheet-grid-solid/ai'
import { baseColumns, columnGroups } from './columns'
import { blank, type Equip } from './data'
import { Calendar, Menu, calendarDay, findBar, menuItem, noteEditor, option, slotMode } from './slots'

export type Bag = Record<string, unknown>
export const bag = ((window as unknown as { t: Bag }).t ??= {}) as Bag
export const q = new URLSearchParams(location.search)

export function Ledger(props: { rows: Equip[]; onRows: (next: Equip[]) => void; loading?: boolean; pageSize?: number }) {
  let grid!: SpreadsheetGridHandle<Equip>
  const initialCols = baseColumns().map((c) => (new URLSearchParams(location.search).has('nopin') ? { ...c, pinned: undefined } : c))
  const [cols, setCols] = createSignal(initialCols)
  const [notes, setNotes] = createSignal<GridCellNote[]>([{ rowKey: 'E0002', columnKey: 'name', text: '部品待ち' }])
  const [changes, setChanges] = createSignal<Pick<GridChanges<Equip>, 'rowCount' | 'cellCount'>>({ rowCount: 0, cellCount: 0 })
  const [pending, setPending] = createSignal<{ request: GridAgentConfirmRequest; answer: (ok: boolean) => void } | null>(null)
  const log: unknown[] = []
  const tools = createGridAgentTools<Equip>({
    grid: () => grid, name: 'eq',
    columns: initialCols, columnGroups, readRows: true, readSelection: true, editCells: true, editNotes: true, addRows: true, deleteRows: true, allowColumnVisibility: true, allowColumnLayout: true,
    confirm: (request) => q.has('ask') ? new Promise<boolean>((res) => setPending({ request, answer: (ok) => { setPending(null); res(ok) } })) : true,
    actions: [
      { name: 'finish', title: '点検済みにする', description: '停止中か要観察の設備を正常に戻す', available: (row) => row.status !== 'ok' || 'もう正常です',
        run: ({ rows }) => { const ids = new Set(rows.map((r) => r.id)); grid.applyRows((prev) => prev.map((r) => (ids.has(r.id) ? { ...r, status: 'ok' as const } : r))) } },
    ],
  })
  Object.assign(bag, { log, tools, notes, cols, changes })
  Object.defineProperty(bag, 'grid', { configurable: true, get: () => grid })
  return (
    <>
      <div class="bar">
        <span data-unsaved>未保存 {changes().rowCount} 行 / {changes().cellCount} セル</span>
        <button type="button" data-save onClick={() => { const c = grid.getChanges(); log.push(['save', c.rowCount]); grid.markChangesSaved(c) }}>保存</button>
        <Show when={pending()} keyed>{(p) => <span data-confirm>{p.request.summary}<button data-yes onClick={() => p.answer(true)}>実行</button><button data-no onClick={() => p.answer(false)}>やめる</button></span>}</Show>
      </div>
      <SpreadsheetGrid<Equip>
        ref={grid} height={520}
        rows={props.rows} onRowsChange={(next) => { log.push(['rows', next.length]); props.onRows(next) }}
        columns={cols()} onColumnsChange={(c) => setCols(c)} columnGroups={columnGroups}
        rowKeyGetter={(r) => r.id} createRow={blank} newRow
        headerFilters trackChanges={{ rows: true }} onChangesChange={(c) => setChanges({ rowCount: c.rowCount, cellCount: c.cellCount })}
        pagination={{ pageSize: props.pageSize ?? 50 }} totalRow fillHandle find={{ replace: true }}
        enableContextMenu="standard" cellNotes={notes()} onCellNotesChange={(n, c) => { log.push(['note', c.type]); setNotes(n) }}
        onPasteSkipped={(e) => log.push(['skipped', e])}
        globalFilterMatch="both" loading={props.loading}
        renderCalendar={(ctx) => slotMode() === 'full' ? <Calendar ctx={ctx} /> : undefined}
        renderCalendarDay={calendarDay}
        renderOption={option} optionHeight={36}
        renderMenu={(ctx) => (slotMode() === 'full' ? <Menu ctx={ctx} /> : undefined)}
        renderMenuItem={menuItem} renderNoteEditor={noteEditor} renderFindBar={findBar}
      />
    </>
  )
}
