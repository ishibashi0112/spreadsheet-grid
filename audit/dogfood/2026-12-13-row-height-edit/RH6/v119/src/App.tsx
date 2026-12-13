// 部品在庫の表(1.19.0 までの書き方)。?s= で場面を切り替える。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridColumn,
  type GridState,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'
import '@ishibashi0112/spreadsheet-grid/style.css'
import { CATEGORIES, STATUSES, createParts, createWithLabels, type Part } from './data'
import { diffRows, push } from './log'

const params = new URLSearchParams(location.search)
const scenario = params.get('s') ?? 'main'
const count = Number(params.get('n') ?? (scenario === 'big' ? 300_000 : 2_000))

let nextId = 900_000

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

function MemoEditor({
  initialText,
  commit,
  cancel,
}: {
  initialText: string
  commit: (value: unknown, direction?: 'down' | 'up' | 'right' | 'left') => unknown
  cancel: () => void
}) {
  return (
    <input
      className="memo-editor"
      autoFocus
      aria-label="メモ を編集"
      defaultValue={initialText}
      onBlur={(event) => commit(event.currentTarget.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          commit(event.currentTarget.value, 'down')
        } else if (event.key === 'Escape') {
          event.preventDefault()
          cancel()
        }
      }}
    />
  )
}

const baseColumns: GridColumn<Part>[] = [
  { key: 'code', title: '品番', width: 110, pinned: 'left', filterType: 'text' },
  { key: 'name', title: '品名', width: 160, editable: true, filterType: 'text' },
  {
    key: 'category',
    title: '分類',
    width: 110,
    editable: true,
    editor: { type: 'select', options: toOptions(CATEGORIES) },
    filterType: 'set',
  },
  {
    key: 'qty',
    title: '数量',
    width: 100,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0, step: 1 },
    validate: ({ value }) =>
      value === null || (Number.isInteger(value) && Number(value) >= 0) || '0 以上の整数で入力してください',
    valueFormatter: numberFormatter(),
    filterType: 'number',
    aggFunc: 'sum',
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
    valueFormatter: numberFormatter({ maximumFractionDigits: 1 }),
    filterType: 'number',
    aggFunc: 'avg',
  },
  { key: 'arrivedAt', title: '入荷日', width: 130, editable: true, editor: { type: 'date' }, filterType: 'dateSet' },
  { key: 'done', title: '検品', width: 70, editable: true, editor: { type: 'checkbox' }, align: 'center' },
  {
    key: 'status',
    title: '状態',
    width: 110,
    editable: true,
    editor: { type: 'select', options: toOptions(STATUSES) },
    filterType: 'set',
  },
  {
    key: 'memo',
    title: 'メモ',
    width: 260,
    editable: true,
    editor: {
      type: 'custom',
      render: (ctx) => <MemoEditor initialText={ctx.initialText} commit={ctx.commit} cancel={ctx.cancel} />,
    },
  },
]

function initialRows(): Part[] {
  if (scenario === 'label') return createWithLabels(count, 25)
  return createParts(count)
}

export function App() {
  const [rows, setRows] = useState<Part[]>(initialRows)
  const rowsRef = useRef(rows)
  const gridRef = useRef<SpreadsheetGridHandle<Part>>(null)
  const [dark, setDark] = useState(false)

  useEffect(() => {
    rowsRef.current = rows
  }, [rows])

  useEffect(() => {
    window.__grid = gridRef.current
    window.__rows = () => rowsRef.current
    window.__setRows = (next) => setRows(next as Part[])
  })
  useEffect(() => {
    window.__initialRows = rowsRef.current
  }, [])

  const handleRowsChange = useCallback((next: Part[]) => {
    push('onRowsChange', { diff: diffRows(rowsRef.current, next) })
    rowsRef.current = next
    setRows(next)
  }, [])

  const columns = useMemo<GridColumn<Part>[]>(() => {
    if (scenario === 'autoh') {
      return baseColumns.map((column) =>
        column.key === 'memo' ? { ...column, autoHeight: true, editor: { type: 'text', multiline: true } } : column,
      )
    }
    if (scenario === 'big') return baseColumns.filter((column) => column.key !== 'memo')
    return baseColumns
  }, [])

  const common = {
    ref: gridRef,
    rows,
    columns,
    onRowsChange: handleRowsChange,
    rowKeyGetter: (row: Part) => row.id,
    height: '100%' as const,
    theme: dark ? ('dark' as const) : ('light' as const),
    onStateChange: (state: GridState) => push('onStateChange', { state }),
    onCellClick: (p: { rowKey: unknown; rowIndex: number; columnKey: string; colIndex: number; value: unknown }) =>
      push('onCellClick', { rowKey: p.rowKey, rowIndex: p.rowIndex, columnKey: p.columnKey, colIndex: p.colIndex, value: p.value }),
    onCellDoubleClick: (p: { rowKey: unknown; columnKey: string }) =>
      push('onCellDoubleClick', { rowKey: p.rowKey, columnKey: p.columnKey }),
    onActiveCellChange: (cell: { rowKey: unknown; rowIndex: number; columnKey: string; colIndex: number; value: unknown } | null) =>
      push('onActiveCellChange', cell ? { rowKey: cell.rowKey, rowIndex: cell.rowIndex, columnKey: cell.columnKey, colIndex: cell.colIndex, value: cell.value } : { cell: null }),
  }

  let grid: React.ReactNode
  if (scenario === 'main') {
    grid = (
      <SpreadsheetGrid
        {...common}
        fillHandle
        enableContextMenu="standard"
        find={{ replace: true }}
        trackChanges
        onChangesChange={(summary) => push('onChangesChange', { summary })}
        newRow={{ placeholder: 'ここに入力して部品を追加' }}
        createRow={() => {
          nextId += 1
          return { id: nextId, code: `N-${nextId}`, name: '', category: '', qty: null, price: null, arrivedAt: null, done: false, memo: '', status: '' }
        }}
        totalRow
        excelShortcuts
        pinnedTopRows={[
          { id: -1, code: '目標', name: '', category: '', qty: 300, price: 250, arrivedAt: null, done: false, memo: '月末までに', status: '' },
        ]}
        pinnedBottomRows={[
          { id: -2, code: '前月', name: '', category: '', qty: 280, price: 240, arrivedAt: null, done: false, memo: '', status: '' },
        ]}
      />
    )
  } else if (scenario === 'detail') {
    grid = (
      <SpreadsheetGrid
        {...common}
        detailRow={{
          height: 160,
          isExpandable: (row) => row.status !== '出庫済',
          render: ({ row, collapse }) => (
            <div className="detail-card">
              <strong>
                {row.code} {row.name} の入出庫
              </strong>
              <label>
                担当者メモ <input aria-label={`${row.code} の担当者メモ`} />
              </label>
              <button type="button" onClick={collapse}>
                閉じる
              </button>
            </div>
          ),
        }}
        onExpandedDetailRowKeysChange={(keys) => push('onExpandedDetailRowKeysChange', { keys })}
      />
    )
  } else if (scenario === 'label') {
    grid = (
      <SpreadsheetGrid
        {...common}
        labelRow={{
          isLabelRow: (row) => row.kind === 'label',
          getLabel: (row) => row.name,
          sticky: true,
          height: 48,
        }}
      />
    )
  } else if (scenario === 'autoh') {
    grid = (
      <SpreadsheetGrid
        {...common}
        verticalAlign="top"
        pinnedTopRows={[
          { id: -1, code: '目標', name: '', category: '', qty: 300, price: 250, arrivedAt: null, done: false, memo: '固定行のメモ', status: '' },
        ]}
        totalRow
      />
    )
  } else {
    grid = <SpreadsheetGrid {...common} />
  }

  return (
    <div className="app">
      <header className="toolbar">
        <h1>部品在庫</h1>
        <span data-testid="count">{rows.length} 行</span>
        <button type="button" onClick={() => setDark((value) => !value)}>
          ダーク切替
        </button>
        <input aria-label="外の入力欄" placeholder="外の入力欄" />
      </header>
      <div className="grid-area">{grid}</div>
    </div>
  )
}
