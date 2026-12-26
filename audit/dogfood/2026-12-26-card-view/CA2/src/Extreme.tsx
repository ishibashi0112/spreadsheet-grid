import { useMemo, useRef, useState } from 'react'
import type { GridColumn, SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid/lite'
import { Grid } from './grid'
const q = new URLSearchParams(location.search)
type Row = Record<string, unknown> & { id: number }
const nCols = Number(q.get('cols') ?? 60), nRows = Number(q.get('n') ?? 50)
const LONG = 'とても長い品名のとても長い説明'.repeat(12) + ' ' + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.repeat(6)
const make = (base: number): Row[] => Array.from({ length: nRows }, (_, i) => { const r: Row = { id: base + i }; for (let c = 0; c < nCols; c++) r['c' + c] = i === 1 && c < 3 ? LONG : `${base + i}-${c}`; return r })
const BAD = q.has('bad') ? { title: 'cc0', subtitle: ['cX', 'c1'], value: 'cY', fields: [{ title: '組', columns: ['c0', 'cZ'] }] } : undefined
function One({ id, base }: { id: string; base: number }) {
  const [rows, setRows] = useState(() => make(base)); const ref = useRef<SpreadsheetGridHandle<Row>>(null)
  const columns = useMemo<GridColumn<Row>[]>(() => Array.from({ length: nCols }, (_, c) => ({ key: 'c' + c, title: `列 ${c + 1}`, width: 120, editor: { type: 'text' as const } })), [])
  const w = window as unknown as { ext: Record<string, unknown> }; w.ext ??= {}; w.ext[id] = { rows: () => rows, grid: () => ref.current }
  return <div data-one={id} className="min-h-0 flex-1"><Grid<Row> ref={ref} rows={rows} columns={columns} rowKeyGetter={(r) => r.id} onRowsChange={setRows} height="100%" view="cards" cardView={BAD} enableGlobalFilter trackChanges theme="class" /></div>
}
export function Extreme() { return <div className="flex h-full flex-col gap-2"><One id="a" base={1} />{q.has('two') && <One id="b" base={1} />}</div> }