// ① 在庫一覧: 行は signal で持つ。ツリー・変更の追跡(行の追加と削除も)・メモ・標準の右クリック・検索と置換・
//    見出しのフィルター欄・詳細フィルター・複数の範囲・印刷・ことばで絞り込み・AI の道具
import { createSignal, onSettled } from 'solid-js'
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridCellNote,
  type GridColumn,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid-solid'
import { GridAskBar, createGridAgentTools, type GridAsk } from '@ishibashi0112/spreadsheet-grid-solid/ai'
import { MONTHS, STATUSES, SUPPLIERS, TAGS, WAREHOUSES, createStockRows, type StockRow } from './data'
import { expose, note } from './debug'

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

const isItem = (row: StockRow) => row.parentId !== null && row.code !== ''

export const stockColumns: GridColumn<StockRow>[] = [
  { key: 'name', title: '品目', width: 260, pinned: 'left', filterType: 'text' },
  { key: 'code', title: '品番', width: 120, filterType: 'text' },
  {
    key: 'warehouse',
    title: '倉庫',
    width: 110,
    editor: { type: 'select', options: toOptions(WAREHOUSES) },
    filterType: 'set',
  },
  { key: 'location', title: '棚', width: 90, filterType: 'text' },
  {
    key: 'qty',
    title: '在庫数',
    width: 100,
    align: 'right',
    editor: { type: 'number', min: 0, integer: true },
    valueFormatter: numberFormatter(),
    filterType: 'number',
    aggFunc: 'sum',
    conditionalFormat: { dataBar: {} },
  },
  {
    key: 'reorderPoint',
    title: '発注点',
    width: 90,
    align: 'right',
    editor: { type: 'number', min: 0, integer: true },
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
    key: 'stockValue',
    title: '在庫金額',
    width: 120,
    align: 'right',
    getValue: (row) => (row.qty != null && row.unitPrice != null ? row.qty * row.unitPrice : null),
    valueFormatter: numberFormatter({ maximumFractionDigits: 0 }),
    aggFunc: 'sum',
    filterType: 'number',
  },
  {
    key: 'supplier',
    title: '仕入先',
    width: 130,
    editor: { type: 'select', options: toOptions(SUPPLIERS), search: true },
    filterType: 'set',
  },
  { key: 'leadDays', title: '納期(日)', width: 90, align: 'right', editor: { type: 'number', min: 0 }, filterType: 'number' },
  {
    key: 'status',
    title: '状態',
    width: 100,
    editor: { type: 'select', options: toOptions(STATUSES) },
    filterType: 'set',
    conditionalFormat: { chips: { 通常: 'good', 要発注: 'warning', 発注済: 'info', 廃番: 'critical' } },
  },
  { key: 'tags', title: 'タグ', width: 180, editor: { type: 'select', options: toOptions(TAGS), multiple: true, search: true } },
  { key: 'lastCounted', title: '棚卸日', width: 120, editor: { type: 'date' }, filterType: 'dateSet' },
  ...MONTHS.map(
    (m): GridColumn<StockRow> => ({
      key: `m${m}`,
      title: `${Number(m)}月出荷`,
      width: 90,
      align: 'right',
      editor: { type: 'number', min: 0, integer: true },
      aggFunc: 'sum',
      filterType: 'number',
    }),
  ),
]

// 決まった文に決まった答えを返す AI のモック(構造化出力の形)
const mockAsk: GridAsk = async (request, { signal }) => {
  await new Promise((r, j) => {
    const t = setTimeout(r, 300)
    signal.addEventListener('abort', () => {
      clearTimeout(t)
      j(new DOMException('aborted', 'AbortError'))
    })
  })
  note(`ask: ${request.text}`)
  ;(window.__p5 as Record<string, unknown>).lastAskRequest = request
  if (request.text.includes('要発注')) {
    return { mode: 'replace', filters: [{ column: 'status', op: 'in', value: null, values: ['要発注'], to: null }], sort: [{ column: 'qty', direction: 'asc' }], search: null, hide: [], show: [], unsupported: [] }
  }
  if (request.text.includes('単価')) {
    return { mode: 'refine', filters: [{ column: 'unitPrice', op: '>', value: '1000', values: null, to: null }], sort: null, search: null, hide: [], show: [], unsupported: [] }
  }
  return { mode: 'replace', filters: [], sort: null, search: null, hide: [], show: [], unsupported: [] }
}

let counter = 90000

export function StockScreen() {
  const [rows, setRows] = createSignal<StockRow[]>(createStockRows())
  const [notes, setNotes] = createSignal<GridCellNote[]>([])
  const [unsaved, setUnsaved] = createSignal({ rowCount: 0, cellCount: 0 })
  const [saving, setSaving] = createSignal(false)
  let grid!: SpreadsheetGridHandle<StockRow>
  let selectedParent: string | null = 'C1-1'

  const agentTools = createGridAgentTools({
    grid: () => grid,
    columns: stockColumns,
    name: 'stock',
    description: '在庫の表',
    columnHints: { unitPrice: false },
    readRows: true,
    readSelection: true,
    editCells: true,
  })

  const save = async () => {
    const changes = grid.getChanges()
    if (changes.rowCount === 0 && !changes.addedCount && !changes.removedCount) return
    setSaving(true)
    note(`save start rows=${changes.rowCount} added=${changes.addedCount} removed=${changes.removedCount}`)
    await new Promise((r) => setTimeout(r, 600))
    grid.markChangesSaved(changes)
    setSaving(false)
    note('save done')
  }

  expose('stock', {
    grid: () => grid,
    rows,
    setRows,
    notes,
    agentTools,
    save,
    selectParent: (key: string) => (selectedParent = key),
  })

  onSettled(() => {
    note('stock settled')
  })

  return (
    <div class="screen">
      <div class="toolbar">
        <strong>在庫一覧(signal)</strong>
        <span data-testid="unsaved">
          未保存 {unsaved().rowCount} 行 / {unsaved().cellCount} セル
        </span>
        <button type="button" disabled={saving()} onClick={() => void save()}>
          {saving() ? '保存中…' : '保存'}
        </button>
        <button type="button" onClick={() => grid.revertChanges()}>
          すべて取り消す
        </button>
        <button type="button" onClick={() => void grid.print({ title: '在庫一覧' })}>
          印刷
        </button>
        <button type="button" onClick={() => grid.openAdvancedFilter()}>
          詳細フィルター
        </button>
        <button type="button" onClick={() => grid.collapseAllTreeRows()}>
          すべて閉じる
        </button>
        <button type="button" onClick={() => grid.expandAllTreeRows()}>
          すべて開く
        </button>
      </div>
      <GridAskBar grid={() => grid} columns={stockColumns} ask={mockAsk} examples={['要発注の品目を在庫の少ない順に']} />
      <div class="grid-area">
        <SpreadsheetGrid
          ref={grid}
          rows={rows()}
          columns={stockColumns}
          onRowsChange={(next) => {
            note(`onRowsChange len=${next.length}`)
            setRows(next)
          }}
          rowKeyGetter={(row) => row.id}
          createRow={() => {
            counter++
            return {
              ...createStockRows(0)[0]!,
              id: `N${counter}`,
              parentId: selectedParent,
              code: `SKU-NEW-${counter}`,
              name: '',
              qty: 0,
              status: '通常',
            }
          }}
          treeData={{ getParentKey: (row) => row.parentId, column: 'name' }}
          canEditCell={(_r, _c, row, column) => isItem(row) || column.key === 'name'}
          trackChanges={{ rows: true }}
          onChangesChange={(s) => {
            note(`onChangesChange rows=${s.rowCount} cells=${s.cellCount}`)
            setUnsaved({ rowCount: s.rowCount, cellCount: s.cellCount })
          }}
          headerFilters
          filterConditions={2}
          enableAdvancedFilter
          showFilterChipBar
          find={{ replace: true }}
          cellNotes={notes()}
          onCellNotesChange={(next, change) => {
            note(`note ${change.type} ${String(change.rowKey)}:${change.columnKey}`)
            setNotes(next)
          }}
          enableContextMenu="standard"
          printShortcut
          copyFormat="rich"
          height="100%"
          onActiveCellChange={(cell) => note(`active ${cell ? `${String(cell.rowKey)}:${cell.columnKey}` : 'null'}`)}
        />
      </div>
    </div>
  )
}
