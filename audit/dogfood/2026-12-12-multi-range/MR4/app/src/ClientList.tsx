import { useRef, useState } from 'react'
import { SpreadsheetGrid, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid'
import { useGridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai'
import { createCustomerColumns } from './columns'
import { generateCustomers, type Customer } from './data'
import { AgentPanel } from './AgentPanel'
import { record } from './log'

const params = new URLSearchParams(location.search)
const columns = createCustomerColumns({ serverSide: false })
const initialRows = generateCustomers(3000, 777, 'K')

// 変わったセルを数える(テストで期待値と比べる)
function diffRows(prev: readonly Customer[], next: readonly Customer[]) {
  const byId = new Map(prev.map((r) => [r.id, r]))
  const cells: { id: number; key: string; from: unknown; to: unknown }[] = []
  for (const row of next) {
    const before = byId.get(row.id)
    if (!before || before === row) continue
    for (const key of Object.keys(row) as (keyof Customer)[]) {
      if (before[key] !== row[key]) cells.push({ id: row.id, key, from: before[key], to: row[key] })
    }
  }
  return cells
}

export function ClientList() {
  const gridRef = useRef<SpreadsheetGridHandle<Customer>>(null)
  const [rows, setRows] = useState<readonly Customer[]>(initialRows)
  const [multi, setMulti] = useState(params.get('multi') !== '0')
  const rowsHolder = useRef(rows)
  rowsHolder.current = rows

  const agentTools = useGridAgentTools({
    grid: gridRef,
    columns,
    name: 'my_customers',
    description: '担当の顧客 3,000 件',
    readRows: true,
    readSelection: { maxCells: Number(params.get('maxCells') ?? 500) },
    editCells: true,
  })
  window.__mr4.grid = gridRef
  window.__mr4.agent = agentTools
  window.__mr4.getRows = () => rowsHolder.current

  return (
    <>
      <div className="toolbar">
        <label>
          <input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} /> 複数の範囲
        </label>
        <button onClick={() => gridRef.current?.openFind({ replace: true })}>検索と置換</button>
        <span>未保存の変更があれば保存ボタンで確定(この表は手元だけ)</span>
      </div>
      <div className="main">
        <div className="grid-area">
          <SpreadsheetGrid
            ref={gridRef}
            rows={rows}
            onRowsChange={(next) => {
              record('onRowsChange', diffRows(rowsHolder.current, next))
              setRows(next)
            }}
            columns={columns}
            rowKeyGetter={(row) => row.id}
            {...(params.get('multi') === 'omit' ? {} : { multiRangeSelection: multi })}
            find={{ replace: true }}
            copyFormat="rich"
            copyHeaders
            onPasteSkipped={(info) => record('pasteSkipped', info)}
            enableContextMenu="standard"
            fillHandle
            excelShortcuts
            trackChanges
            height="100%"
          />
        </div>
        <AgentPanel tools={agentTools} />
      </div>
    </>
  )
}
