// 受注明細(1.18.0 までの書き方。multiRangeSelection は書かない)
//   ?mode=default | page | excel | groups | rowsel で構成を切り替える(点検用)
import { useCallback, useMemo, useRef, useState } from 'react'
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridCellRef,
  type GridColumn,
  type GridSelection,
  type GridState,
  type SpreadsheetGridHandle,
  type SpreadsheetGridSlotContext,
} from '@ishibashi0112/spreadsheet-grid'
import '@ishibashi0112/spreadsheet-grid/style.css'
import { REPS, STATUSES, createLines, fakeServer, type OrderLine } from './data'

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

type LogEntry = { t: string; [k: string]: unknown }
declare global {
  interface Window {
    __log: LogEntry[]
    __grid: SpreadsheetGridHandle<OrderLine> | null
    __rows: () => OrderLine[]
  }
}
window.__log = window.__log ?? []
const log = (e: LogEntry) => {
  window.__log.push(e)
}

const mode = new URLSearchParams(location.search).get('mode') ?? 'default'
const nParam = Number(new URLSearchParams(location.search).get('n') ?? '0')
const ROW_COUNT = nParam > 0 ? nParam : mode === 'page' ? 230 : 3000

const columns: GridColumn<OrderLine>[] = [
  { key: 'orderNo', title: '受注番号', width: 100, pinned: 'left', editable: false, filterType: 'text' },
  { key: 'customer', title: '得意先', width: 170, filterType: 'set' },
  { key: 'rep', title: '担当', width: 90, editor: { type: 'select', options: toOptions(REPS) }, filterType: 'set' },
  { key: 'item', title: '品名', width: 150, filterType: 'text' },
  {
    key: 'qty',
    title: '数量',
    width: 80,
    align: 'right',
    editor: { type: 'number', min: 0, step: 1 },
    validate: ({ value }) => value === null || Number(value) >= 0 || '0 以上で入力してください',
    filterType: 'number',
    aggFunc: 'sum',
  },
  {
    key: 'price',
    title: '単価',
    width: 90,
    align: 'right',
    editor: { type: 'number', min: 0 },
    valueFormatter: numberFormatter({ maximumFractionDigits: 0 }),
    filterType: 'number',
  },
  {
    key: 'discount',
    title: '値引%',
    width: 80,
    align: 'right',
    editor: { type: 'number', min: 0, max: 50 },
    filterType: 'number',
  },
  {
    key: 'amount',
    title: '金額',
    width: 110,
    align: 'right',
    editable: false,
    getValue: (r) => (r.qty ?? 0) * (r.price ?? 0) * (1 - (r.discount ?? 0) / 100),
    valueFormatter: numberFormatter({ maximumFractionDigits: 0 }),
  },
  { key: 'dueDate', title: '納期', width: 120, editor: { type: 'date' }, filterType: 'dateSet' },
  {
    key: 'status',
    title: '状態',
    width: 90,
    editor: { type: 'select', options: toOptions(STATUSES) },
    filterType: 'set',
  },
  { key: 'memo', title: '備考', width: 120, pinned: 'right' },
]

const groups = [
  { key: 'who', title: '取引', children: ['customer', 'rep'] },
  { key: 'money', title: '数量と金額', children: ['qty', 'price', 'discount', 'amount'] },
]

const rowKeyGetter = (row: OrderLine) => row.id

export function describeRange(r: NonNullable<GridSelection>): string {
  if (r.type === 'row') return `行 ${r.startRow + 1}〜${r.endRow + 1}`
  if (r.type === 'col') return `列 ${r.startCol + 1}〜${r.endCol + 1}`
  return `(${r.range.start.row + 1},${r.range.start.col + 1})〜(${r.range.end.row + 1},${r.range.end.col + 1})`
}

export function App() {
  const [rows, setRows] = useState(() => createLines(ROW_COUNT))
  const rowsRef = useRef(rows)
  rowsRef.current = rows
  window.__rows = () => rowsRef.current
  const gridRef = useRef<SpreadsheetGridHandle<OrderLine>>(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [unsaved, setUnsaved] = useState(0)

  const setGridRef = useCallback((h: SpreadsheetGridHandle<OrderLine> | null) => {
    gridRef.current = h
    window.__grid = h
  }, [])

  const onRowsChange = useCallback((next: OrderLine[]) => {
    const prev = rowsRef.current
    const changed: { id: number; keys: string[] }[] = []
    const byId = new Map(prev.map((r) => [r.id, r]))
    for (const r of next) {
      const p = byId.get(r.id)
      if (!p) {
        changed.push({ id: r.id, keys: ['<new>'] })
        continue
      }
      if (p === r) continue
      const keys = (Object.keys(r) as (keyof OrderLine)[]).filter((k) => p[k] !== r[k])
      changed.push({ id: r.id, keys: keys.map((k) => `${k}=${JSON.stringify(r[k])}`) })
    }
    log({ t: 'rows', count: next.length, changed })
    setRows(next)
  }, [])

  const onStateChange = useCallback((s: GridState) => {
    log({ t: 'state', s: JSON.parse(JSON.stringify(s)) })
  }, [])
  const onActiveCellChange = useCallback((c: GridCellRef<OrderLine> | null) => {
    log({ t: 'active', c: c ? { rowIndex: c.rowIndex, colIndex: c.colIndex, columnKey: c.column.key, rowKey: c.rowKey } : null })
  }, [])

  const save = async () => {
    const grid = gridRef.current
    if (!grid) return
    const changes = grid.getChanges()
    if (changes.rowCount === 0) {
      setMessage('保存する変更はありません')
      return
    }
    setSaving(true)
    try {
      await fakeServer.save(changes.rows.map((r) => r.row))
      grid.markChangesSaved(changes)
      setMessage(`${changes.rowCount} 行を保存しました`)
    } catch (e) {
      setMessage(`保存に失敗しました: ${(e as Error).message}`)
    } finally {
      setSaving(false)
    }
  }

  const extra = useMemo(() => {
    switch (mode) {
      case 'page':
        return { pagination: { pageSize: 50 } as const }
      case 'excel':
        return { excelShortcuts: true as const }
      case 'groups':
        return { columnGroups: groups }
      case 'rowsel':
        return { enableRowSelection: true }
      case 'multi':
        return { multiRangeSelection: true }
      case 'multiexcel':
        return { multiRangeSelection: true, excelShortcuts: true as const }
      case 'multipage':
        return { multiRangeSelection: true, pagination: { pageSize: 50 } as const }
      case 'multibar':
        return {
          multiRangeSelection: true,
          renderBottomBar: (ctx: SpreadsheetGridSlotContext<OrderLine>) => (
            <div className="my-bar" data-testid="my-bar">
              範囲 {ctx.selectionRanges?.length ?? 0} 個: {(ctx.selectionRanges ?? []).map((r) => describeRange(r)).join(' / ')}
            </div>
          ),
        }
      default:
        return {}
    }
  }, [])

  return (
    <div className="app">
      <header className="toolbar">
        <h1>受注明細</h1>
        <span className="status" data-testid="mode">
          構成: {mode}
        </span>
        <button type="button" onClick={save} disabled={saving}>
          {saving ? '保存中…' : `保存(未保存 ${unsaved} 行)`}
        </button>
        <button type="button" data-testid="export-sel" onClick={() => {
          const d = gridRef.current?.getExportData({ scope: 'selection' })
          log({ t: 'export', rows: d?.rows.length, cols: d?.columns.map((c) => c.key), first: d?.rows[0]?.map((c) => c.text) })
        }}>
          選択を書き出す
        </button>
        <button type="button" data-testid="read-ranges" onClick={() => {
          const g = gridRef.current
          if (!g) return
          const ranges = g.getSelectionRanges()
          log({ t: 'ranges', ranges: JSON.parse(JSON.stringify(ranges)), perRange: ranges.map((_, i) => g.getExportData({ scope: 'selection', rangeIndex: i }).rows.length) })
          setMessage(`範囲 ${ranges.length} 個`)
        }}>
          範囲を読む
        </button>
        <button type="button" onClick={() => gridRef.current?.downloadCsv('orders.csv')}>
          CSV
        </button>
        <span className="status" data-testid="message">
          {message}
        </span>
      </header>
      <div className="grid-area">
        <SpreadsheetGrid
          ref={setGridRef}
          rows={rows}
          columns={columns}
          onRowsChange={onRowsChange}
          rowKeyGetter={rowKeyGetter}
          height="100%"
          ariaLabel="受注明細"
          fillHandle
          find={{ replace: true }}
          enableContextMenu="standard"
          trackChanges
          onChangesChange={(s) => setUnsaved(s.rowCount)}
          onStateChange={onStateChange}
          onActiveCellChange={onActiveCellChange}
          onCellClick={(p) => log({ t: 'click', row: p.rowIndex, col: p.colIndex, key: p.column.key, ctrl: p.event.ctrlKey, meta: p.event.metaKey, shift: p.event.shiftKey })}
          onCellDoubleClick={(p) => log({ t: 'dblclick', row: p.rowIndex, col: p.colIndex })}
          onRowSelectionChange={(m) => log({ t: 'rowsel', m: JSON.parse(JSON.stringify(m)) })}
          onUndoRedoStateChange={(s) => log({ t: 'undo', s })}
          onContextMenuOpen={(p) => log({ t: 'ctxmenu', target: p.target.type, row: p.target.rowIndex, col: p.target.type === 'cell' ? p.target.colIndex : null, sel: p.isTargetSelected, selection: JSON.parse(JSON.stringify(p.selection)) })}
          onPasteSkipped={(p) => log({ t: 'pasteSkipped', n: p.cells.length })}
          {...extra}
        />
      </div>
    </div>
  )
}