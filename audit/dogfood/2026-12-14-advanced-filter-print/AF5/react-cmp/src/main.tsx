import { StrictMode, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { SpreadsheetGrid, type SpreadsheetGridHandle, type GridFilterState, type GridState } from '@ishibashi0112/spreadsheet-grid'
import '@ishibashi0112/spreadsheet-grid/style.css'
import { columns } from './columns'
import { createInspections, type Inspection } from './data'

const params = new URLSearchParams(location.search)
const COUNT = Number(params.get('count') ?? 200)
declare global { interface Window { __grid?: SpreadsheetGridHandle<Inspection> | null; __log: { filters: GridFilterState[]; state: GridState[] }; __rows: () => Inspection[] } }
window.__log = { filters: [], state: [] }

function App() {
  const [rows, setRows] = useState(() => createInspections(COUNT))
  const gridRef = useRef<SpreadsheetGridHandle<Inspection>>(null)
  window.__rows = () => rows
  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', padding: 12, boxSizing: 'border-box', gap: 8 }}>
      <div><button type="button" data-test="open-af" onClick={() => gridRef.current?.openAdvancedFilter()}>詳細フィルター</button>
      <button type="button" data-test="print" onClick={() => gridRef.current?.print({ title: '設備の点検記録' })}>印刷</button></div>
      <div style={{ flex: 1, minHeight: 0 }}>
        <SpreadsheetGrid
          ref={(h: SpreadsheetGridHandle<Inspection> | null) => { gridRef.current = h; window.__grid = h }}
          rows={rows}
          columns={columns}
          onRowsChange={setRows}
          rowKeyGetter={(row) => row.id}
          height="100%"
          theme="light"
          enableAdvancedFilter
          showFilterChipBar
          printShortcut
          totalRow
          find
          onFiltersChange={(f) => { window.__log.filters.push(f) }}
          onStateChange={(s) => { window.__log.state.push(s) }}
        />
      </div>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
