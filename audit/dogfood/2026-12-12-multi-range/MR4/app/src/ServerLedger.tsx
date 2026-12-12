import { useRef, useState } from 'react'
import {
  SpreadsheetGrid,
  type GridSelection,
  type ServerSideDataSource,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'
import { useGridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai'
import { TOTAL_CUSTOMERS, fetchCustomers, saveCustomers, serverControl, serverLog } from './fakeServer'
import { createCustomerColumns } from './columns'
import type { Customer } from './data'
import { AgentPanel } from './AgentPanel'
import { record } from './log'

const params = new URLSearchParams(location.search)
const failParam = params.get('fail')
if (failParam !== null) serverControl.setFailRate(Number(failParam))
const delayParam = params.get('delay')
if (delayParam !== null) {
  const [min, max] = delayParam.split('-').map(Number)
  serverControl.setDelay(min, max ?? min)
}
window.__mr4.server = serverControl
window.__mr4.serverLog = serverLog

const columns = createCustomerColumns({ serverSide: true })

// dataSource は 1 回だけ作る(サンプルのとおり)
const dataSource: ServerSideDataSource<Customer> = {
  getRows: ({ startIndex, endIndex, query, signal }) => fetchCustomers({ startIndex, endIndex, query, signal }),
  updateRows: async ({ updates }) => {
    record('updateRows', updates.map((u) => ({ rowKey: u.rowKey, rowIndex: u.rowIndex, changes: u.changes })))
    await saveCustomers(updates.map((u) => u.row))
  },
  initialRowCount: TOTAL_CUSTOMERS,
}

function describeRange(r: NonNullable<GridSelection>): string {
  if (r.type === 'row') return `行 ${r.startRow + 1}〜${r.endRow + 1}`
  if (r.type === 'col') return `列 ${r.startCol}〜${r.endCol}`
  return `R${r.range.start.row + 1}C${r.range.start.col}:R${r.range.end.row + 1}C${r.range.end.col}`
}

export function ServerLedger() {
  const gridRef = useRef<SpreadsheetGridHandle<Customer>>(null)
  const [refetch, setRefetch] = useState<'skeleton' | 'keep'>(params.get('refetch') === 'keep' ? 'keep' : 'skeleton')
  const [multi, setMulti] = useState(params.get('multi') !== '0')
  const [writeError, setWriteError] = useState<string | null>(null)
  const maxCells = Number(params.get('maxCells') ?? 500)

  const agentTools = useGridAgentTools({
    grid: gridRef,
    columns,
    name: 'customers',
    description: '顧客台帳(全顧客 10 万件。サーバーから読む)',
    columnHints: params.get('hide') ? { creditLimit: '円', sales: '円・前年度', [params.get('hide') as string]: false } : { creditLimit: '円', sales: '円・前年度' },
    readRows: true,
    readSelection: { maxCells },
    editCells: true,
    onToolCall: (call) => record('toolCall', { name: call.name }),
  })

  window.__mr4.grid = gridRef
  window.__mr4.agent = agentTools

  const exportSelection = () => {
    const grid = gridRef.current
    if (!grid) return
    const ranges = grid.getSelectionRanges()
    const out = ranges.map((range, index) => ({
      range: describeRange(range),
      data: grid.getExportData({ scope: 'selection', rangeIndex: index }),
    }))
    record('exportSelection', out)
    console.log('選んだ範囲のエクスポート', out)
  }

  return (
    <>
      <div className="toolbar">
        <label>
          取り直しの見せ方
          <select value={refetch} onChange={(e) => setRefetch(e.target.value as 'skeleton' | 'keep')}>
            <option value="skeleton">読み込み中の行(既定)</option>
            <option value="keep">前の行を残す(keep)</option>
          </select>
        </label>
        <label>
          <input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} /> 複数の範囲
        </label>
        <button onClick={() => gridRef.current?.refreshServerSide()}>サーバーから取り直す</button>
        <button onClick={exportSelection}>選んだ範囲を書き出す</button>
        <button
          onClick={() => {
            const rows = gridRef.current?.getSelectedRows() ?? []
            record('selectedRows', rows.map((r) => r.id))
            alert(`${rows.length} 社を選んでいます`)
          }}
        >
          選んだ顧客の数
        </button>
      </div>
      <div className="main">
        <div className="grid-area">
          <SpreadsheetGrid
            ref={gridRef}
            dataSource={dataSource}
            columns={columns}
            rowKeyGetter={(row) => row.id}
            serverSideRefetch={refetch}
            // S ランクの与信限度額は審査部だけが変える
            canEditCell={(_rowIndex, _colIndex, row, column) => !(column.key === 'creditLimit' && row.rank === 'S')}
            {...(params.get('multi') === 'omit' ? {} : { multiRangeSelection: multi })}
            enableContextMenu="standard"
            fillHandle
            excelShortcuts
            find
            height="100%"
            theme={(params.get('theme') as 'light' | 'dark' | 'auto' | null) ?? undefined}
            onServerSideWriteError={(error, { updates }) => {
              record('writeError', updates.map((u) => ({ rowKey: u.rowKey, changes: u.changes })))
              setWriteError(`${(error as Error).message}(${updates.length} 社)`)
              setTimeout(() => setWriteError(null), 4000)
            }}
          />
        </div>
        <AgentPanel tools={agentTools} />
      </div>
      {writeError && <div className="toast">{writeError}</div>}
    </>
  )
}
