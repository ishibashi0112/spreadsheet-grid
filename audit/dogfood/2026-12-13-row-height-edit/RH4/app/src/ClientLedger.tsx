// 顧客台帳(手元の 3,000 件): 行単位の編集・検索と置換・複数の範囲・行ごとの高さ。
import { useCallback, useRef, useState } from 'react'
import { SpreadsheetGrid, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid'
import { useGridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai'
import { createColumns, generateCustomers, validateCustomer, type Customer } from './customers'
import { log, useLog } from './eventLog'

const initialRows = generateCustomers(3000, 777)
const columns = createColumns({ wrapNote: true })
const rowKeyGetter = (row: Customer) => row.id
// 備考の長い行は高く(コンポーネントの外で作る)
export let rowHeightCalls = 0
const getRowHeight = (row: Customer) => {
  rowHeightCalls += 1
  return row.note.length > 60 ? 88 : row.note.length > 20 ? 56 : undefined
}

const params = new URLSearchParams(location.search)

export function ClientLedger() {
  const gridRef = useRef<SpreadsheetGridHandle<Customer>>(null)
  const [rows, setRows] = useState(initialRows)
  const latestRows = useRef(rows)
  const [editMode, setEditMode] = useState<'row' | 'cell'>(params.get('edit') === 'cell' ? 'cell' : 'row')
  const [useHeights, setUseHeights] = useState(params.get('heights') !== '0')
  const [useValidate, setUseValidate] = useState(params.get('validate') !== '0')
  const editing = useRef(false)
  const entries = useLog('client')

  const handleRowsChange = useCallback((next: Customer[]) => {
    // どの行が変わったかを記録(保存で 1 回だけか・ほかの行を書き換えていないか)
    const prev = latestRows.current
    const changed: { id: number; before: Partial<Customer>; after: Partial<Customer> }[] = []
    const len = Math.max(prev.length, next.length)
    for (let i = 0; i < len; i += 1) {
      const a = prev[i]
      const b = next[i]
      if (a === b) continue
      const before: Partial<Customer> = {}
      const after: Partial<Customer> = {}
      for (const key of Object.keys({ ...a, ...b }) as (keyof Customer)[]) {
        if (a?.[key] !== b?.[key]) {
          ;(before as Record<string, unknown>)[key] = a?.[key]
          ;(after as Record<string, unknown>)[key] = b?.[key]
        }
      }
      changed.push({ id: b?.id ?? a?.id ?? -1, before, after })
    }
    log('client', 'rowsChange', { length: next.length, changed: changed.slice(0, 50), changedCount: changed.length })
    latestRows.current = next
    setRows(next)
  }, [])

  const agentTools = useGridAgentTools({
    grid: gridRef,
    columns,
    name: 'customers',
    readRows: true,
    readSelection: true,
    editCells: true,
  })

  ;(window as unknown as { __client: unknown }).__client = {
    grid: gridRef,
    tools: agentTools,
    rows: () => latestRows.current,
    heightCalls: () => rowHeightCalls,
    editing: () => editing.current,
  }

  return (
    <div className="page">
      <div className="toolbar">
        <label>
          編集
          <select value={editMode} onChange={(e) => setEditMode(e.target.value as 'row' | 'cell')} data-testid="editMode">
            <option value="row">行単位</option>
            <option value="cell">セル単位</option>
          </select>
        </label>
        <label>
          <input type="checkbox" checked={useHeights} onChange={(e) => setUseHeights(e.target.checked)} />
          行ごとの高さ
        </label>
        <label>
          <input type="checkbox" checked={useValidate} onChange={(e) => setUseValidate(e.target.checked)} />
          行の検査
        </label>
        <button
          type="button"
          data-testid="save-all"
          onClick={() => {
            if (editing.current && gridRef.current?.stopRowEdit() === false) {
              log('client', 'saveAll', { blocked: true })
              return
            }
            log('client', 'saveAll', { rows: latestRows.current.length })
          }}
        >
          すべて保存
        </button>
        <button type="button" data-testid="open-replace" onClick={() => gridRef.current?.openFind({ replace: true })}>
          検索と置換
        </button>
      </div>
      <div className="body">
        <div className="grid-area">
          <SpreadsheetGrid<Customer>
            ref={gridRef}
            rows={rows}
            onRowsChange={handleRowsChange}
            columns={columns}
            rowKeyGetter={rowKeyGetter}
            height="100%"
            editMode={editMode}
            validateRow={useValidate ? validateCustomer : undefined}
            getRowHeight={useHeights ? getRowHeight : undefined}
            find={{ replace: true }}
            multiRangeSelection
            enableContextMenu="standard"
            fillHandle
            trackChanges
            onRowEditStart={(p) => {
              editing.current = true
              log('client', 'rowEditStart', p)
            }}
            onRowEditStop={(p) => {
              editing.current = false
              log('client', 'rowEditStop', p)
            }}
            onFindChange={(p) => log('client', 'findChange', p)}
            onPasteSkipped={(p) => log('client', 'pasteSkipped', p)}
          />
        </div>
        <div className="side">
          <h3>記録(onRowsChange / 行の編集)</h3>
          <div className="log" data-testid="client-log">
            {entries
              .slice(-40)
              .map((e) => `${e.seq} ${e.type} ${JSON.stringify(e.data).slice(0, 240)}`)
              .join('\n')}
          </div>
        </div>
      </div>
    </div>
  )
}
