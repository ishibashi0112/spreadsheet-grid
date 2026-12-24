// ③ 入荷予定: 行は非同期の memo(サーバーから読む)。編集はその場で action で保存して refresh する。
//    mode='latest' は rows={latest(rows)}、mode='plain' は rows={rows()}
import { Loading, action, createMemo, createSignal, isPending, latest, refresh } from 'solid-js'
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid-solid'
import { WAREHOUSES, type Arrival } from './data'
import { api, serverControl } from './server'
import { expose, note } from './debug'

const columns: GridColumn<Arrival>[] = [
  { key: 'poNo', title: '発注番号', width: 130, editable: false, filterType: 'text' },
  { key: 'supplier', title: '仕入先', width: 120, editable: false, filterType: 'set' },
  { key: 'itemName', title: '品名', width: 180, editable: false, filterType: 'text' },
  { key: 'expected', title: '予定数', width: 90, align: 'right', editable: false, filterType: 'number' },
  {
    key: 'received',
    title: '入荷数',
    width: 90,
    align: 'right',
    editor: { type: 'number', min: 0, integer: true },
    filterType: 'number',
  },
  { key: 'arrivalDate', title: '入荷日', width: 120, editor: { type: 'date' }, filterType: 'dateSet' },
  { key: 'warehouse', title: '倉庫', width: 100, editable: false, filterType: 'set' },
  { key: 'inspected', title: '検品', width: 70, editor: { type: 'checkbox' } },
]

export function ArrivalsScreen(props: { mode: 'latest' | 'plain'; noLoading?: boolean }) {
  const [warehouse, setWarehouse] = createSignal('すべて')
  const rows = createMemo(async () => api.list(warehouse()))
  const [lastError, setLastError] = createSignal('')
  let grid!: SpreadsheetGridHandle<Arrival>

  const save = action(function* (next: Arrival[]) {
    const prev = new Set(latest(rows) ?? [])
    const changed = next.filter((r) => !prev.has(r))
    const changes = grid.getChanges()
    note(`arrivals action start changed=${changed.length} unsaved=${changes.rowCount}`)
    try {
      yield api.save(changed)
      grid.markChangesSaved(changes)
      setLastError('')
    } catch (e) {
      setLastError(String(e))
      note(`arrivals action error ${String(e)}`)
      throw e
    }
    refresh(rows)
    note('arrivals action end')
  })

  expose('arrivals', {
    grid: () => grid,
    rows: () => latest(rows),
    setWarehouse,
    serverControl,
    api,
    refreshRows: () => refresh(rows),
  })

  return (
    <div class="screen">
      <div class="toolbar">
        <strong>入荷予定(非同期・{props.mode === 'latest' ? 'latest(rows)' : 'rows()'})</strong>
        <select value={warehouse()} onChange={(e) => setWarehouse(e.currentTarget.value)}>
          <option value="すべて">すべて</option>
          {WAREHOUSES.map((w) => (
            <option value={w}>{w}</option>
          ))}
        </select>
        <button type="button" onClick={() => refresh(rows)}>
          読み直す
        </button>
        <button
          type="button"
          onClick={() => {
            api.touch(1, 999)
            refresh(rows)
          }}
        >
          他の人が更新(id=1)
        </button>
        <span data-testid="arrivals-error">{lastError()}</span>
      </div>
      <Loading fallback={<p data-testid="arrivals-loading">読み込み中…</p>}>
        <p data-testid="arrivals-pending">{isPending(() => rows()) ? '更新中…' : '最新'}</p>
        <div class="grid-area">
          <SpreadsheetGrid
            ref={grid}
            rows={props.mode === 'latest' ? latest(rows) : rows()}
            columns={columns}
            rowKeyGetter={(row) => row.id}
            onRowsChange={(next) => {
              note(`arrivals onRowsChange len=${next.length}`)
              void save(next).catch(() => {})
            }}
            trackChanges
            loading={props.noLoading ? false : isPending(() => rows())}
            height="100%"
            onActiveCellChange={(cell) => note(`arrivals active ${cell ? `${String(cell.rowKey)}:${cell.columnKey}` : 'null'}`)}
          />
        </div>
      </Loading>
    </div>
  )
}
