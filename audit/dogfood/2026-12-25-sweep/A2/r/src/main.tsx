import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid'
import '@ishibashi0112/spreadsheet-grid/style.css'
import { w, mkRows, mkCols, logged } from '../../shared'
w.mkRows = mkRows; w.mkCols = mkCols
let root: any
function App({ make }: any) {
  const [p, setP] = useState<any>(() => make({ mkRows, mkCols }))
  const [rows, setRows] = useState<any>(() => p.rows ?? mkRows())
  const [cols, setCols] = useState<any>(() => p.columns ?? mkCols())
  const [ctl] = useState(() => ({ grid: null as any }))
  w.rows = () => rows; w.cols = () => cols
  w.setRows = (r: any) => flushSync(() => setRows(r)); w.patch = (x: any) => flushSync(() => setP((q: any) => ({ ...q, ...x }))); w.setCols = (c: any) => flushSync(() => setCols(c))
  const G: any = SpreadsheetGrid
  const [L] = useState(() => logged(p))
  const { noLog: _n, columns: _c, rows: _r, noRowsChange, noKey, before, ...rest } = p
  return <div><input id="before" /><button id="bb">b</button><div style={p.box ?? {}}><G ref={(h: any) => { w.grid = h ?? w.grid; ctl.grid = h }} rows={rows} columns={cols}
    {...(noRowsChange ? {} : { onRowsChange: (r: any) => { w.log.push(['onRowsChange', r.length]); setRows(r) } })}
    onColumnsChange={(c: any) => { w.log.push(['onColumnsChange', c.map((x: any) => x.key)]); setCols(c) }}
    {...(noKey ? {} : { rowKeyGetter: (r: any) => r.id })} {...rest} {...L} /></div><input id="after" /></div>
}
w.mount = (src: string) => { root?.unmount(); w.log.length = 0; const make = new Function('h', 'return (' + src + ')'); root = createRoot(document.getElementById('root')!); flushSync(() => root.render(<App make={make} />)) }
w.unmount = () => root.unmount()
w.ready = true