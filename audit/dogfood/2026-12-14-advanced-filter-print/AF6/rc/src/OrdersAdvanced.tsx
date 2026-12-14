// 詳細フィルターと印刷を足した受注台帳(1.21.0 の候補で足したもの)。
import { useRef, useState } from 'react'
import {
  SpreadsheetGrid,
  type GridFilterState,
  type GridPrintOptions,
  type GridPrintResult,
  type GridState,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'
import { columns } from './columns'
import type { Order } from './data'

export type OrdersAdvancedProps = {
  initialRows: Order[]
  onFiltersChange?: (filters: GridFilterState) => void
  onStateChange?: (state: GridState) => void
  onPrinted?: (result: GridPrintResult) => void
  gridRef?: { current: SpreadsheetGridHandle<Order> | null }
  manualFiltering?: boolean
}

export function OrdersAdvanced({ initialRows, onFiltersChange, onStateChange, onPrinted, gridRef: outerRef, manualFiltering }: OrdersAdvancedProps) {
  const [rows, setRows] = useState(initialRows)
  const innerRef = useRef<SpreadsheetGridHandle<Order>>(null)
  const [printResult, setPrintResult] = useState<GridPrintResult | null>(null)
  const doPrint = async (options?: GridPrintOptions) => {
    const result = await innerRef.current?.print({ title: '受注台帳', ...options })
    if (result) {
      setPrintResult(result)
      onPrinted?.(result)
    }
  }
  return (
    <div className="app">
      <header className="toolbar">
        <h1>受注台帳(詳細フィルター)</h1>
        <button type="button" onClick={() => innerRef.current?.openAdvancedFilter()}>
          詳細フィルター
        </button>
        <button type="button" onClick={() => void doPrint()}>
          印刷
        </button>
        <button type="button" onClick={() => void doPrint({ scope: 'selection', orientation: 'landscape', summary: false })}>
          選んだ範囲を印刷
        </button>
        <output aria-label="印刷の結果">{printResult ? `${printResult.status} / ${printResult.rowCount} 行` : ''}</output>
      </header>
      <div className="grid-area">
        <SpreadsheetGrid
          ref={(handle) => {
            innerRef.current = handle
            if (outerRef) outerRef.current = handle
          }}
          rows={rows}
          columns={columns}
          onRowsChange={setRows}
          rowKeyGetter={(row) => row.id}
          height="100%"
          enableAdvancedFilter
          printShortcut
          showFilterChipBar
          headerFilters
          totalRow
          manualFiltering={manualFiltering}
          onFiltersChange={onFiltersChange}
          onStateChange={onStateChange}
        />
      </div>
    </div>
  )
}
