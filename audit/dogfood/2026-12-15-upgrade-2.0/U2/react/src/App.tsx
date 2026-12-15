// React 版で同じ表(同じ tarball の React 版)。既定の比べ用。signal 相当の useState で持つ
import { useEffect, useRef, useState } from 'react'
import {
  SpreadsheetGrid,
  type GridColumn,
  type GridContextMenuParams,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'
import { columns as initialColumns, legacyColumns } from './columns'
import type { Inspection } from './data'
import { fetchInspections, saveInspections } from './server'

declare global {
  interface Window {
    __grid?: SpreadsheetGridHandle<Inspection>
    __log: { filters: unknown[]; state: unknown[]; saves: number; saveErrors: string[]; prints: unknown[]; events: Record<string, unknown>[] }
  }
}

const params = new URLSearchParams(location.search)
const FEATURES = params.get('features') === '1'
const LEGACY = params.get('legacy') === '1'
const MR = params.get('mr') === '1'
const XK = params.get('xk') === '1'

window.__log = { filters: [], state: [], saves: 0, saveErrors: [], prints: [], events: [] }
const logEvent = (type: string, data: Record<string, unknown> = {}) => {
  window.__log.events.push({ type, t: Math.round(performance.now()), ...data })
}

const legacyProps = MR || XK
  ? { ...(MR ? { multiRangeSelection: true } : {}), ...(XK ? { excelShortcuts: true } : {}) }
  : LEGACY
  ? {
      excelShortcuts: { fillDown: false, fillRight: false, fillSelection: false, today: false, selectRow: false, selectColumn: false },
      multiRangeSelection: false,
    }
  : {}

export function App() {
  const [rows, setRows] = useState<Inspection[]>([])
  const [columns, setColumns] = useState<GridColumn<Inspection>[]>(LEGACY ? legacyColumns : initialColumns)
  const rowsHolder = useRef<Inspection[]>([])
  const grid = useRef<SpreadsheetGridHandle<Inspection>>(null)

  useEffect(() => {
    void fetchInspections().then((list) => { logEvent('fetch-end'); rowsHolder.current = list; setRows(list) })
  }, [])
  useEffect(() => { window.__grid = grid.current ?? undefined })

  const onRowsChange = (next: Inspection[]) => {
    logEvent('onRowsChange', { len: next.length })
    const before = rowsHolder.current
    const changed = next.filter((row, i) => row !== before[i])
    rowsHolder.current = next
    setRows(next)
    saveInspections(changed)
      .then(() => { window.__log.saves += 1 })
      .catch((error: Error) => { window.__log.saveErrors.push(error.message) })
  }

  const logMenu = (p: GridContextMenuParams<Inspection>) => {
    logEvent('contextMenuOpen', {
      target: p.target.type === 'cell' ? { type: 'cell', row: p.target.rowIndex, col: p.target.colIndex } : { type: 'rowHeader', row: p.target.rowIndex },
      isTargetSelected: p.isTargetSelected,
      selection: p.selection ? JSON.parse(JSON.stringify(p.selection)) : null,
      activeCell: p.activeCell,
      ranges: p.selectionRanges.length,
      defaultItems: p.defaultItems.length,
      revertItems: p.revertItems.length,
    })
  }

  return (
    <div className="app">
      <div className="grid-area" style={{ height: 640 }}>
        <SpreadsheetGrid<Inspection>
          ref={grid}
          rows={rows}
          columns={columns}
          onColumnsChange={setColumns}
          onRowsChange={onRowsChange}
          rowKeyGetter={(row) => row.id}
          height="100%"
          theme="light"
          enableAdvancedFilter
          showFilterChipBar
          printShortcut
          totalRow
          find
          trackChanges={FEATURES}
          fillHandle={FEATURES}
          enableContextMenu={FEATURES ? 'standard' : undefined}
          onContextMenuOpen={logMenu}
          onChangesChange={(c) => logEvent('changes', { rowCount: c.rowCount, cellCount: c.cellCount })}
          onActiveCellChange={(cell) => logEvent('activeCell', { cell: cell ? { row: cell.rowIndex, col: cell.colIndex, key: cell.columnKey } : null })}
          onCellClick={(p) => logEvent('cellClick', { row: p.rowIndex, col: p.colIndex, ctrl: p.event.ctrlKey, meta: p.event.metaKey })}
          {...legacyProps}
        />
      </div>
    </div>
  )
}