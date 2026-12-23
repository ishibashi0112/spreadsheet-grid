// ② 発注明細: 行は createStore で持ち、onRowsChange を reconcile で戻す。
//    ページ送り・セルの結合・行単位の編集・入力行・差分の表示(baseline / changedOnly)・元に戻す / やり直す・メモ・右クリック
import { createSignal, createStore, reconcile, snapshot } from 'solid-js'
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridCellNote,
  type GridColumn,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid-solid'
import { ORDER_STATUSES, SUPPLIERS, createOrderLines, type OrderLine } from './data'
import { expose, note } from './debug'

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

const columns: GridColumn<OrderLine>[] = [
  { key: 'orderNo', title: '発注番号', width: 130, pinned: 'left', spanRows: true, filterType: 'text', editable: false },
  { key: 'supplier', title: '仕入先', width: 120, spanRows: true, editor: { type: 'select', options: toOptions(SUPPLIERS) }, filterType: 'set' },
  { key: 'orderedAt', title: '発注日', width: 120, spanRows: true, editor: { type: 'date' }, filterType: 'dateSet' },
  { key: 'itemCode', title: '品番', width: 120, filterType: 'text' },
  { key: 'itemName', title: '品名', width: 180, filterType: 'text' },
  {
    key: 'qty',
    title: '数量',
    width: 90,
    align: 'right',
    editor: { type: 'number', min: 1, integer: true },
    validationMode: 'reject',
    filterType: 'number',
  },
  {
    key: 'unitPrice',
    title: '単価',
    width: 100,
    align: 'right',
    editor: { type: 'number', min: 0 },
    valueFormatter: numberFormatter({ maximumFractionDigits: 0 }),
    filterType: 'number',
  },
  {
    key: 'amount',
    title: '金額',
    width: 120,
    align: 'right',
    getValue: (row) => row.qty * row.unitPrice,
    valueFormatter: numberFormatter({ maximumFractionDigits: 0 }),
    filterType: 'number',
  },
  { key: 'dueDate', title: '納期', width: 120, editor: { type: 'date' }, filterType: 'dateSet' },
  {
    key: 'status',
    title: '状態',
    width: 100,
    editor: { type: 'select', options: toOptions(ORDER_STATUSES) },
    filterType: 'set',
    conditionalFormat: { chips: { 下書き: 'neutral', 発注済: 'info', 一部入荷: 'warning', 入荷済: 'good', 取消: 'critical' } },
  },
  { key: 'memo', title: '備考', width: 200, editor: { type: 'text', multiline: true } },
]

const validateRow = (row: OrderLine) => {
  if (!row.itemName) return { itemName: '品名は必須です' }
  if (row.dueDate && row.orderedAt && row.dueDate < row.orderedAt) return '納期は発注日より後にします'
  return undefined
}

let nextId = 100000

export function OrdersScreen() {
  const initial = createOrderLines()
  const [state, setState] = createStore<{ rows: OrderLine[] }>({ rows: initial })
  const [baseline, setBaseline] = createSignal<OrderLine[]>(initial.map((r) => ({ ...r })))
  const [changedOnly, setChangedOnly] = createSignal(false)
  const [rowMode, setRowMode] = createSignal(true)
  const [notes, setNotes] = createSignal<GridCellNote[]>([])
  const [summary, setSummary] = createSignal('')
  const [undoState, setUndoState] = createSignal({ canUndo: false, canRedo: false })
  let grid!: SpreadsheetGridHandle<OrderLine>

  const save = async () => {
    const changes = grid.getChanges()
    const sent = snapshot(state.rows) as OrderLine[]
    note(`orders save rows=${changes.rowCount} added=${changes.addedCount} removed=${changes.removedCount}`)
    await new Promise((r) => setTimeout(r, 500))
    setBaseline(sent.map((r) => ({ ...r })))
    note('orders save done')
  }

  expose('orders', {
    grid: () => grid,
    state,
    setState,
    snapshotRows: () => snapshot(state.rows),
    baseline,
    save,
    setChangedOnly,
    setRowMode,
  })

  return (
    <div class="screen">
      <div class="toolbar">
        <strong>発注明細(store + reconcile)</strong>
        <span data-testid="diff-summary">{summary()}</span>
        <label>
          <input type="checkbox" checked={changedOnly()} onChange={(e) => setChangedOnly(e.currentTarget.checked)} />
          変更のある行だけ
        </label>
        <label>
          <input type="checkbox" checked={rowMode()} onChange={(e) => setRowMode(e.currentTarget.checked)} />
          行単位で編集
        </label>
        <button type="button" disabled={!undoState().canUndo} onClick={() => grid.undo()}>
          元に戻す
        </button>
        <button type="button" disabled={!undoState().canRedo} onClick={() => grid.redo()}>
          やり直す
        </button>
        <button type="button" onClick={() => void save()}>
          保存
        </button>
        <button type="button" onClick={() => grid.goToNextChange()}>
          次の変更
        </button>
        <button
          type="button"
          onClick={() =>
            // 外から 1 行の値を変える(他の人の更新が届いた想定)
            setState((s) => {
              const r = s.rows[2]
              if (r) r.memo = `外から更新 ${new Date().toISOString().slice(11, 19)}`
            })
          }
        >
          外から更新
        </button>
      </div>
      <div class="grid-area">
        <SpreadsheetGrid
          ref={grid}
          rows={state.rows}
          columns={columns}
          onRowsChange={(next) => {
            note(`orders onRowsChange len=${next.length}`)
            setState((s) => {
              reconcile(next, 'id')(s.rows)
            })
          }}
          rowKeyGetter={(row) => row.id}
          createRow={() => ({
            id: nextId++,
            orderNo: 'PO-NEW',
            supplier: SUPPLIERS[0],
            orderedAt: '2026-12-17',
            itemCode: '',
            itemName: '',
            qty: 1,
            unitPrice: 0,
            dueDate: '',
            status: '下書き',
            memo: '',
          })}
          newRow
          pagination={{ pageSize: 50 }}
          editMode={rowMode() ? 'row' : 'cell'}
          validateRow={validateRow}
          trackChanges={{ baseline: baseline(), changedOnly: changedOnly(), showRemoved: true }}
          onChangesChange={(s) => setSummary(`変更 ${s.cellCount} セル / 追加 ${s.addedCount ?? 0} / 削除 ${s.removedCount ?? 0}`)}
          onUndoRedoStateChange={(u) => setUndoState({ canUndo: u.canUndo, canRedo: u.canRedo })}
          cellNotes={notes()}
          onCellNotesChange={(next) => setNotes(next)}
          enableContextMenu="standard"
          find={{ replace: true }}
          headerFilters
          height="100%"
          onActiveCellChange={(cell) => note(`orders active ${cell ? `${String(cell.rowKey)}:${cell.columnKey}` : 'null'}`)}
        />
      </div>
    </div>
  )
}
