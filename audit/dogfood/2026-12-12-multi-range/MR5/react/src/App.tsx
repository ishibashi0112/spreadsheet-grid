// React 版の比較用(Solid 版の App.tsx と同じ表)
import { useEffect, useRef, useState } from 'react'
import { SpreadsheetGrid, type GridSelection, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid'
import '@ishibashi0112/spreadsheet-grid/style.css'
import { createMonth, newShift, type MonthRow, type Shift } from './data'
import { fetchShifts, saveShifts } from './fakeServer'
import { monthColumns, monthGroups, shiftColumns } from './columns'

const params = new URLSearchParams(location.search)
const multi = params.get('multi') !== '0'
const customBar = params.get('bar') === 'custom'
const theme = (params.get('theme') ?? 'light') as 'light' | 'dark'

type Change = { id: string; key: string; from: unknown; to: unknown }
type ChangeLog = { grid: string; changed: Change[]; added: string[]; removed: string[] }
declare global {
  interface Window {
    __shift?: SpreadsheetGridHandle<Shift> | null
    __month?: SpreadsheetGridHandle<MonthRow> | null
    __changes: ChangeLog[]
    __shiftRows: () => Shift[]
    __monthRows: () => MonthRow[]
    __setShowShift: (v: boolean) => void
  }
}
window.__changes = []

function diffRows<T extends { id: string }>(grid: string, prev: readonly T[], next: readonly T[]) {
  const before = new Map(prev.map((r) => [r.id, r]))
  const nextIds = new Set(next.map((r) => r.id))
  const changed: Change[] = []
  const added: string[] = []
  for (const r of next) {
    const b = before.get(r.id)
    if (!b) { added.push(r.id); continue }
    if (b === r) continue
    for (const k of Object.keys(r) as (keyof T & string)[]) {
      if (b[k] !== r[k]) changed.push({ id: r.id, key: k, from: b[k], to: r[k] })
    }
  }
  const removed = prev.filter((r) => !nextIds.has(r.id)).map((r) => r.id)
  window.__changes.push({ grid, changed, added, removed })
}

const rangeLabel = (r: NonNullable<GridSelection>) =>
  r.type === 'cell'
    ? `R${r.range.start.row + 1}C${r.range.start.col + 1}:R${r.range.end.row + 1}C${r.range.end.col + 1}`
    : r.type === 'row'
      ? `行 ${r.startRow + 1}〜${r.endRow + 1}`
      : `列 ${r.startCol + 1}〜${r.endCol + 1}`

function ShiftBoard() {
  const [rows, setRows] = useState<Shift[]>([])
  const [loading, setLoading] = useState(true)
  const [dirty, setDirty] = useState<Set<string>>(new Set())
  const [toast, setToast] = useState<string | null>(null)
  const gridRef = useRef<SpreadsheetGridHandle<Shift>>(null)
  const rowsRef = useRef(rows)
  useEffect(() => {
    rowsRef.current = rows
    window.__shiftRows = () => [...rowsRef.current]
  }, [rows])
  useEffect(() => {
    window.__shift = gridRef.current
    let alive = true
    fetchShifts().then((r) => { if (alive) { setRows(r); setLoading(false) } })
    return () => { alive = false }
  }, [])
  const onRowsChange = (next: Shift[]) => {
    diffRows('shift', rows, next)
    const d = new Set(dirty)
    const before = new Map(rows.map((r) => [r.id, r]))
    for (const r of next) if (before.get(r.id) !== r) d.add(r.id)
    setDirty(d)
    setRows(next)
  }
  const save = async () => {
    const target = rows.filter((r) => dirty.has(r.id))
    try {
      await saveShifts(target)
      setDirty(new Set())
      setToast(`${target.length} 件を保存しました`)
    } catch (e) {
      setToast(`保存に失敗しました: ${String(e)}`)
    }
    setTimeout(() => setToast(null), 2500)
  }
  return (
    <>
      <div className="toolbar">
        <button type="button" onClick={save} disabled={dirty.size === 0}>保存({dirty.size} 件)</button>
        <button type="button" onClick={() => gridRef.current?.selectRanges([
          { type: 'col', startCol: 2, endCol: 2 },
          { type: 'col', startCol: 5, endCol: 5 },
        ])}>店舗と時間の列を選ぶ</button>
        <span className="status">行の持ち方: react / {loading ? '読み込み中…' : `${rows.length.toLocaleString()} 件`}</span>
      </div>
      <div className="grid-area">
        <SpreadsheetGrid
          ref={gridRef}
          rows={rows}
          columns={shiftColumns}
          onRowsChange={onRowsChange}
          rowKeyGetter={(row) => row.id}
          createRow={newShift}
          height="100%"
          theme={theme}
          loading={loading}
          multiRangeSelection={multi}
          fillHandle
          excelShortcuts
          enableContextMenu="standard"
          enableColumnFilter
          find={{ replace: true }}
          renderBottomBar={customBar ? (ctx) => (
            <div className="my-bar" data-testid="my-bar">
              <span>範囲 {ctx.selectionRanges?.length ?? 0} 個</span>
              <span data-testid="my-bar-ranges">{(ctx.selectionRanges ?? []).map(rangeLabel).join(' / ')}</span>
              <span>合計 {ctx.selectionAggregates?.sum ?? '-'}(数値 {ctx.selectionAggregates?.numericCount ?? 0} 個)</span>
            </div>
          ) : undefined}
        />
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  )
}

function MonthBoard() {
  const [rows, setRows] = useState<MonthRow[]>(createMonth)
  const gridRef = useRef<SpreadsheetGridHandle<MonthRow>>(null)
  const rowsRef = useRef(rows)
  useEffect(() => { rowsRef.current = rows; window.__monthRows = () => [...rowsRef.current] }, [rows])
  useEffect(() => { window.__month = gridRef.current }, [])
  return (
    <div className="grid-area">
      <SpreadsheetGrid
        ref={gridRef}
        rows={rows}
        columns={monthColumns}
        columnGroups={monthGroups}
        onRowsChange={(next) => { diffRows('month', rows, next); setRows(next) }}
        rowKeyGetter={(row) => row.id}
        height="100%"
        theme={theme}
        multiRangeSelection={multi}
        fillHandle
        excelShortcuts
        enableContextMenu="standard"
      />
    </div>
  )
}

export function App() {
  const [page, setPage] = useState(params.get('page') === 'month' ? 'month' : 'shift')
  const [show, setShow] = useState(true)
  useEffect(() => { window.__setShowShift = setShow }, [])
  return (
    <div className="app" data-theme={theme}>
      <header className="toolbar tabs">
        <h1>シフトの割り当て表(React)</h1>
        <button type="button" aria-pressed={page === 'shift'} onClick={() => setPage('shift')}>シフト一覧</button>
        <button type="button" aria-pressed={page === 'month'} onClick={() => setPage('month')}>月の割り当て</button>
        <label><input type="checkbox" checked={show} onChange={(e) => setShow(e.currentTarget.checked)} />表を出す</label>
      </header>
      {show && (page === 'shift' ? <ShiftBoard /> : <MonthBoard />)}
    </div>
  )
}
