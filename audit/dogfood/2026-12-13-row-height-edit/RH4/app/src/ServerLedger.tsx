// 顧客台帳(serverSide): 100,000 件をサーバーから必要な分だけ取り、行単位で直して保存する。
import { useMemo, useRef, useState } from 'react'
import {
  SpreadsheetGrid,
  type GridRowEditStopParams,
  type ServerSideDataSource,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'
import { useGridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai'
import { createColumns, validateCustomer, type Customer } from './customers'
import { TOTAL_CUSTOMERS, fetchCustomers, saveCustomers, serverState } from './fakeServer'
import { log, useLog } from './eventLog'

// dataSource はコンポーネントの外で 1 回だけ作る(作り直すと読み込み直しになる)
const dataSource: ServerSideDataSource<Customer> = {
  getRows: (p) => fetchCustomers(p),
  updateRows: async ({ updates }) => {
    log('server', 'updateRows', updates.map((u) => ({ rowKey: u.rowKey, rowIndex: u.rowIndex, changes: u.changes, row: u.row, previousRow: u.previousRow })))
    await saveCustomers(updates.map((update) => update.row))
  },
  initialRowCount: TOTAL_CUSTOMERS,
  blockSize: 100,
}

const rowKeyGetter = (row: Customer) => row.id
const columns = createColumns()

const params = new URLSearchParams(location.search)

export function ServerLedger() {
  const gridRef = useRef<SpreadsheetGridHandle<Customer>>(null)
  const [refetch, setRefetch] = useState<'skeleton' | 'keep'>(params.get('refetch') === 'keep' ? 'keep' : 'skeleton')
  const [paginated, setPaginated] = useState(params.get('pagination') === '1')
  const [editMode, setEditMode] = useState<'row' | 'cell'>(params.get('edit') === 'cell' ? 'cell' : 'row')
  const [failRate, setFailRate] = useState(serverState.failRate)
  const [editing, setEditing] = useState<string | null>(null)
  const [toolName, setToolName] = useState('customers_set_cells')
  const [toolInput, setToolInput] = useState('{"edits":[{"rowKey":1,"column":"owner","value":"鈴木 一郎"}]}')
  const [toolOutput, setToolOutput] = useState('')
  const entries = useLog('server')

  const agentTools = useGridAgentTools({
    grid: gridRef,
    columns,
    name: 'customers',
    description: '顧客台帳(サーバーから読む 100,000 件)',
    columnHints: { creditLimit: '円', balance: '円' },
    readRows: true,
    readSelection: true,
    editCells: true,
    onToolCall: ({ name, input, output }) => log('server', 'toolCall', { name, input, output }),
  })

  const pagination = useMemo(() => (paginated ? { pageSize: 50 } : undefined), [paginated])

  ;(window as unknown as { __server: unknown }).__server = { grid: gridRef, tools: agentTools }

  return (
    <div className="page">
      <div className="toolbar">
        <label>
          取り直しの見せ方
          <select value={refetch} onChange={(e) => setRefetch(e.target.value as 'skeleton' | 'keep')} data-testid="refetch">
            <option value="skeleton">読み込み中の行(既定)</option>
            <option value="keep">前の行を薄く(keep)</option>
          </select>
        </label>
        <label>
          <input type="checkbox" checked={paginated} onChange={(e) => setPaginated(e.target.checked)} data-testid="pagination" />
          ページ送り
        </label>
        <label>
          編集
          <select value={editMode} onChange={(e) => setEditMode(e.target.value as 'row' | 'cell')} data-testid="editMode">
            <option value="row">行単位</option>
            <option value="cell">セル単位</option>
          </select>
        </label>
        <label>
          失敗
          <select
            value={String(failRate)}
            onChange={(e) => {
              serverState.failRate = Number(e.target.value)
              setFailRate(Number(e.target.value))
            }}
            data-testid="failRate"
          >
            <option value="0">失敗しない</option>
            <option value="0.1">10 回に 1 回</option>
            <option value="1">いつも失敗</option>
          </select>
        </label>
        <button type="button" onClick={() => gridRef.current?.refreshServerSide()} data-testid="refresh">
          再読み込み
        </button>
        <button
          type="button"
          data-testid="save-external"
          onClick={() => {
            const ok = gridRef.current?.stopRowEdit()
            log('server', 'externalSave', { stopRowEdit: ok })
          }}
        >
          編集中の行を保存
        </button>
        <span className="status">{editing ? <span className="badge warn">編集中: {editing}</span> : <span className="badge">表示中</span>}</span>
      </div>
      <div className="body">
        <div className="grid-area">
          <SpreadsheetGrid<Customer>
            ref={gridRef}
            dataSource={dataSource}
            columns={columns}
            rowKeyGetter={rowKeyGetter}
            height="100%"
            serverSideRefetch={refetch}
            pagination={pagination}
            editMode={editMode}
            validateRow={validateCustomer}
            enableGlobalFilter
            onRowEditStart={(p) => {
              setEditing(p.row.name)
              log('server', 'rowEditStart', p)
            }}
            onRowEditStop={(p: GridRowEditStopParams<Customer>) => {
              setEditing(null)
              log('server', 'rowEditStop', p)
            }}
            onServerSideWriteError={(error, p) => log('server', 'writeError', { error: String(error), updates: p.updates })}
            onServerSideLoadError={(error, p) => log('server', 'loadError', { error: String(error), ...p })}
            onPageChange={(info) => log('server', 'pageChange', info)}
          />
        </div>
        <div className="side">
          <h3>記録(updateRows / 行の編集)</h3>
          <div className="log" data-testid="server-log">
            {entries
              .slice(-40)
              .map((e) => `${e.seq} ${e.type} ${JSON.stringify(e.data).slice(0, 200)}`)
              .join('\n')}
          </div>
          <div className="tool-panel">
            <strong>AI の道具を自分で呼ぶ</strong>
            <select value={toolName} onChange={(e) => setToolName(e.target.value)} data-testid="tool-name">
              {agentTools.definitions.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
            <textarea value={toolInput} onChange={(e) => setToolInput(e.target.value)} data-testid="tool-input" />
            <button
              type="button"
              data-testid="tool-run"
              onClick={async () => {
                const output = await agentTools.execute(toolName, toolInput)
                setToolOutput(JSON.stringify(output, null, 1))
              }}
            >
              実行
            </button>
            <pre className="log" style={{ maxHeight: 160 }} data-testid="tool-output">
              {toolOutput}
            </pre>
          </div>
        </div>
      </div>
    </div>
  )
}
