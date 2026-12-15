// manualFiltering の clientSide の表: 状態だけを受けて、自前で絞る(サーバーへ送る想定の形)
import { useMemo, useRef, useState } from 'react'
import { SpreadsheetGrid, type GridFilterState, type GridSortState, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid'
import { customerColumns } from './columns'
import { generateCustomers, type Customer } from './data'
import { applyQuery } from './filterEngine'
import { V1, V1_EXCEL } from './LedgerPage'

const source = generateCustomers(20_000, 777)
const manualLog: { filters: GridFilterState[]; computeCount: number } = { filters: [], computeCount: 0 }
;(window as unknown as { __manualLog: typeof manualLog; __manualSource: Customer[] }).__manualLog = manualLog
;(window as unknown as { __manualSource: Customer[] }).__manualSource = source

export function ManualPage() {
  const gridRef = useRef<SpreadsheetGridHandle<Customer>>(null)
  const [filters, setFilters] = useState<GridFilterState>({ globalText: '', columnFilters: {} })
  const [sort, setSort] = useState<GridSortState>([])
  const [all, setAll] = useState(source)
  const rows = useMemo(() => {
    manualLog.computeCount++
    return applyQuery(all, { ...filters, advancedFilter: filters.advancedFilter ?? undefined, sort }, ['code', 'company', 'contact', 'note'])
  }, [all, filters, sort])
  ;(window as unknown as { __manualGrid: typeof gridRef }).__manualGrid = gridRef

  return (
    <div className="page">
      <header className="toolbar">
        <h1>顧客台帳(手動の絞り込み)</h1>
        <span data-testid="manual-count">{rows.length.toLocaleString()} 件</span>
        <button type="button" onClick={() => gridRef.current?.openAdvancedFilter()} data-testid="manual-open-adv">
          詳細フィルター
        </button>
        <button type="button" onClick={() => void gridRef.current?.print({ title: '顧客台帳(手動)' })} data-testid="manual-print">
          印刷
        </button>
      </header>
      <div className="grid-wrap">
        <SpreadsheetGrid
          ref={gridRef}
          rows={rows}
          onRowsChange={(next) => {
            const byId = new Map(next.map((r) => [r.id, r]))
            setAll((prev) => prev.map((r) => byId.get(r.id) ?? r))
          }}
          columns={customerColumns}
          rowKeyGetter={(row) => row.id}
          manualFiltering
          excelShortcuts={V1 ? V1_EXCEL : undefined}
          multiRangeSelection={V1 ? false : undefined}
          manualSorting
          enableAdvancedFilter
          showFilterChipBar
          height="100%"
          onFiltersChange={(f) => {
            manualLog.filters.push(f)
            setFilters(f)
          }}
          onSortChange={setSort}
        />
      </div>
    </div>
  )
}
