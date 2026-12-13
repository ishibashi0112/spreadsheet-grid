// 1.20.0 の候補: 行ごとの高さ + 行単位の編集を足した部品在庫の表
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridColumn,
  type GridRowEditStopParams,
  type GridRowHeightContext,
  type GridRowValidationResult,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'
import '@ishibashi0112/spreadsheet-grid/style.css'
import { CATEGORIES, STATUSES, type Part } from '../data'

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

export const columns: GridColumn<Part>[] = [
  { key: 'code', title: '品番', width: 110, pinned: 'left' },
  { key: 'name', title: '品名', width: 160, editable: true },
  { key: 'category', title: '分類', width: 110, editable: true, editor: { type: 'select', options: toOptions(CATEGORIES) } },
  {
    key: 'qty',
    title: '数量',
    width: 100,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0, step: 1 },
    valueFormatter: numberFormatter(),
  },
  {
    key: 'price',
    title: '単価',
    width: 100,
    align: 'right',
    editable: true,
    editor: { type: 'number' },
    validate: ({ value }) => value === null || Number(value) <= 1000 || '単価は 1,000 以下',
    validationMode: 'reject',
  },
  { key: 'arrivedAt', title: '入荷日', width: 130, editable: true, editor: { type: 'date' } },
  { key: 'done', title: '検品', width: 70, editable: true, editor: { type: 'checkbox' }, align: 'center' },
  { key: 'status', title: '状態', width: 110, editable: true, editor: { type: 'select', options: toOptions(STATUSES) } },
  { key: 'memo', title: 'メモ', width: 260, editable: true, wrapText: true, editor: { type: 'text', multiline: true } },
]

// 行ごとの高さ(コンポーネントの外で作る)
export const getRowHeight = (row: Part, ctx: GridRowHeightContext) => {
  if (ctx.pinned) return 44
  if (row.memo.length > 40) return 72
  if (row.memo.length > 15) return 52
  return undefined
}

// 行の検査
export const validateRow = (row: Part): GridRowValidationResult => {
  if (!row.name) return { name: '品名は必須です' }
  if (row.status === '出庫済' && !row.arrivedAt) return { arrivedAt: '出庫済の行は入荷日が必須です' }
  if ((row.qty ?? 0) * (row.price ?? 0) > 100_000) return '金額(数量 × 単価)が 100,000 を超えています'
  return undefined
}

export type InventoryProps = {
  initialRows: Part[]
  onSave?: (rows: Part[]) => void
  onRowEditStop?: (params: GridRowEditStopParams<Part>) => void
  onRowsChangeSpy?: (rows: Part[]) => void
}

export function Inventory({ initialRows, onSave, onRowEditStop, onRowsChangeSpy }: InventoryProps) {
  const [rows, setRows] = useState(initialRows)
  const gridRef = useRef<SpreadsheetGridHandle<Part>>(null)
  const editing = useRef(false)
  const latestRows = useRef(rows)
  const [message, setMessage] = useState('')

  const handleRowsChange = useCallback(
    (next: Part[]) => {
      latestRows.current = next
      onRowsChangeSpy?.(next)
      setRows(next)
    },
    [onRowsChangeSpy],
  )

  const save = () => {
    if (editing.current && gridRef.current?.stopRowEdit() === false) {
      setMessage('直すところがあるので保存できません')
      return
    }
    onSave?.(latestRows.current)
    setMessage(`${latestRows.current.length} 行を保存しました`)
  }

  useEffect(() => {
    const w = window as unknown as Record<string, unknown>
    w.__grid = gridRef.current
    w.__rows = () => latestRows.current
  })

  return (
    <div className="app">
      <header className="toolbar">
        <h1>部品在庫(行の編集)</h1>
        <button type="button" onClick={save}>
          サーバーへ保存
        </button>
        <button type="button" onClick={() => gridRef.current?.stopRowEdit({ cancel: true })}>
          編集をやめる
        </button>
        <input aria-label="外の入力欄" placeholder="外の入力欄" />
        <span role="status">{message}</span>
      </header>
      <div className="grid-area">
        <SpreadsheetGrid
          ref={gridRef}
          rows={rows}
          columns={columns}
          onRowsChange={handleRowsChange}
          rowKeyGetter={(row) => row.id}
          height="100%"
          getRowHeight={getRowHeight}
          editMode="row"
          validateRow={validateRow}
          trackChanges
          onRowEditStart={() => {
            editing.current = true
          }}
          onRowEditStop={(params) => {
            editing.current = false
            onRowEditStop?.(params)
          }}
          pinnedTopRows={[
            { id: -1, code: '目標', name: '', category: '', qty: 300, price: 250, arrivedAt: null, done: false, memo: '', status: '' },
          ]}
        />
      </div>
    </div>
  )
}
