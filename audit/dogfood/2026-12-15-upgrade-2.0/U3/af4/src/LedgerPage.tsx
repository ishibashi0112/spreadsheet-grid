import { useEffect, useMemo, useRef, useState } from 'react'
import {
  SpreadsheetGrid,
  type GridAdvancedFilter,
  type GridFilterState,
  type GridPrintOptions,
  type GridPrintResult,
  type GridState,
  type ServerSideDataSource,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'
import { GridAskBar, useGridAgentTools, type GridAsk } from '@ishibashi0112/spreadsheet-grid/ai'
import { customerColumns } from './columns'
import { TOTAL_CUSTOMERS, type Customer } from './data'
import { getRows, serverConfig, updateRows, type FailMode } from './fakeServer'
import { askAnswers } from './askAnswers'

type Log = { filters: GridFilterState[]; states: GridState[]; asks: unknown[]; prints: GridPrintResult[]; applies: unknown[]; menus: unknown[]; clicks: unknown[]; active: unknown[] }
// ?plain: 1.20.0 と比べるとき、新しい props を外す
const PLAIN = new URLSearchParams(location.search).has('plain')
// ?v1: 2.0 の既定の変化を 1.x の形に戻す(手引きの書き方)
export const V1 = new URLSearchParams(location.search).has('v1')
export const V1_EXCEL = { fillDown: false, fillRight: false, fillSelection: false, today: false, selectRow: false, selectColumn: false } as const
const log: Log = { filters: [], states: [], asks: [], prints: [], applies: [], menus: [], clicks: [], active: [] }
;(window as unknown as { __log: Log }).__log = log

const STORAGE_KEY = 'af4-ledger-state'

const ask: GridAsk = async (request, { signal }) => {
  log.asks.push(request)
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, 400)
    signal.addEventListener('abort', () => {
      clearTimeout(t)
      reject(signal.reason)
    })
  })
  const answer = askAnswers[request.text.trim()]
  if (!answer) throw new Error('擬似 AI: 決まった答えがありません')
  return answer
}

export function LedgerPage() {
  const gridRef = useRef<SpreadsheetGridHandle<Customer>>(null)
  const [refetch, setRefetch] = useState<'skeleton' | 'keep'>('skeleton')
  const [paged, setPaged] = useState(false)
  const [failMode, setFailMode] = useState<FailMode>(serverConfig.failMode)
  const [lastFilters, setLastFilters] = useState<GridFilterState | null>(null)
  const [printResult, setPrintResult] = useState<string>('')
  const [message, setMessage] = useState('')

  const dataSource = useMemo<ServerSideDataSource<Customer>>(
    () => ({ getRows, updateRows, initialRowCount: TOTAL_CUSTOMERS, blockSize: 100 }),
    [],
  )

  const agentTools = useGridAgentTools({
    grid: gridRef,
    columns: customerColumns,
    name: 'customers',
    description: '顧客台帳(serverSide)',
    readRows: true,
    readSelection: true,
  })
  useEffect(() => {
    ;(window as unknown as { __agent: typeof agentTools }).__agent = agentTools
  }, [agentTools])
  useEffect(() => {
    ;(window as unknown as { __grid: typeof gridRef }).__grid = gridRef
  }, [])

  useEffect(() => {
    serverConfig.failMode = failMode
  }, [failMode])

  const doPrint = async (options?: GridPrintOptions) => {
    const result = await gridRef.current?.print({ title: '顧客台帳', ...options })
    if (result) {
      log.prints.push(result)
      setPrintResult(`${result.status} / ${result.rowCount} 行`)
    }
  }

  const exampleFilter: GridAdvancedFilter = {
    join: 'or',
    items: [
      { columnKey: 'region', filter: { kind: 'select', value: '関東' } },
      {
        columnKey: 'annualSales',
        filter: { kind: 'number', raw: '4,000,000 以上', parsed: { mode: 'comparison', operator: '>=', value: 4_000_000 } },
      },
    ],
  }

  return (
    <div className="page">
      <header className="toolbar">
        <h1>顧客台帳</h1>
        <label>
          取り直しの見せ方
          <select value={refetch} onChange={(e) => setRefetch(e.target.value as 'skeleton' | 'keep')} data-testid="refetch">
            <option value="skeleton">読み込み中の行</option>
            <option value="keep">前の行を薄く</option>
          </select>
        </label>
        <label>
          <input type="checkbox" checked={paged} onChange={(e) => setPaged(e.target.checked)} data-testid="paged" />
          ページ送り
        </label>
        <label>
          失敗
          <select value={failMode} onChange={(e) => setFailMode(e.target.value as FailMode)} data-testid="failmode">
            <option value="random">10 回に 1 回</option>
            <option value="off">なし</option>
            <option value="always">いつも</option>
          </select>
        </label>
        <button type="button" onClick={() => gridRef.current?.openAdvancedFilter()} data-testid="open-adv">
          詳細フィルター
        </button>
        <button type="button" onClick={() => void doPrint()} data-testid="print-view">
          印刷
        </button>
        <button type="button" onClick={() => void doPrint({ scope: 'selection' })} data-testid="print-selection">
          選んだ範囲を印刷
        </button>
        <button type="button" onClick={() => void doPrint({ scope: 'page', orientation: 'landscape' })} data-testid="print-page">
          このページを横向きで印刷
        </button>
        <button type="button" onClick={() => gridRef.current?.applyState({ filters: { advancedFilter: exampleFilter } })} data-testid="apply-example">
          例: 関東 または 売上 400 万以上
        </button>
        <button type="button" onClick={() => gridRef.current?.applyState({ filters: { advancedFilter: null } })} data-testid="apply-null">
          詳細を外す
        </button>
        <button
          type="button"
          onClick={() => {
            const state = gridRef.current?.getState()
            if (state) {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
              setMessage('絞り込みを保存しました')
            }
          }}
          data-testid="save-state"
        >
          絞り込みを保存
        </button>
        <button
          type="button"
          onClick={() => {
            const saved = localStorage.getItem(STORAGE_KEY)
            if (saved) gridRef.current?.applyState(JSON.parse(saved))
          }}
          data-testid="load-state"
        >
          保存した絞り込みに戻す
        </button>
        <span className="message">{message}</span>
        <span className="print-result" data-testid="print-result">
          {printResult}
        </span>
      </header>
      <GridAskBar grid={gridRef} columns={customerColumns} ask={ask} examples={['関東の S ランク', '売上が多い順']} onError={(e) => setMessage(String(e))} onApply={(e) => log.applies.push(JSON.parse(JSON.stringify(e)))} />
      <div className="grid-wrap">
        <SpreadsheetGrid
          key={paged ? 'paged' : 'all'}
          ref={gridRef}
          dataSource={dataSource}
          columns={customerColumns}
          rowKeyGetter={(row) => row.id}
          serverSideRefetch={refetch}
          pagination={paged ? { pageSize: 50 } : undefined}
          enableAdvancedFilter={!PLAIN}
          showFilterChipBar
          printShortcut={!PLAIN}
          height="100%"
          onFiltersChange={(filters) => {
            log.filters.push(filters)
            setLastFilters(filters)
          }}
          onStateChange={(state) => log.states.push(state)}
          onServerSideLoadError={() => setMessage('読み込みに失敗しました')}
          enableContextMenu="standard"
          excelShortcuts={V1 ? V1_EXCEL : undefined}
          multiRangeSelection={V1 ? false : undefined}
          getContextMenuItems={(params) => {
            log.menus.push(JSON.parse(JSON.stringify({ target: { ...params.target, row: undefined, column: params.target.type === 'cell' ? params.target.column.key : undefined }, selection: params.selection, selectionRanges: params.selectionRanges, activeCell: params.activeCell, isTargetSelected: params.isTargetSelected, defaultItems: params.defaultItems })))
            return [...(params.defaultItems ?? []), 'separator', { id: 'mark', label: '印を付ける', onSelect: () => log.menus.push('selected:mark') }]
          }}
          onCellClick={(params) => log.clicks.push({ rowIndex: params.rowIndex, columnKey: params.columnKey, ctrl: params.event.ctrlKey })}
          onActiveCellChange={(cell) => log.active.push(cell ? { rowIndex: cell.rowIndex, columnKey: cell.columnKey } : null)}
        />
      </div>
      <details className="debug">
        <summary>onFiltersChange の最後の値</summary>
        <pre data-testid="last-filters">{JSON.stringify(lastFilters, null, 2)}</pre>
      </details>
    </div>
  )
}
