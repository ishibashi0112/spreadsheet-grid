import { createSignal, flush } from 'solid-js'
import { render } from '@solidjs/web'
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid-solid'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
import { w, mkRows, mkCols, logged } from '../../shared'
w.mkRows = mkRows; w.mkCols = mkCols
let dispose: any
function App(props: any) {
  const init = props.make({ mkRows, mkCols })
  const [p, setP] = createSignal<any>(init)
  const [rows, setRows] = createSignal<any>(init.rows ?? mkRows())
  const [cols, setCols] = createSignal<any>(init.columns ?? mkCols())
  w.rows = () => rows(); w.cols = () => cols()
  w.setRows = (r: any) => { setRows(() => typeof r === 'function' ? r(rows()) : r); flush() }; w.patch = (x: any) => { setP((q: any) => ({ ...q, ...x })); flush() }; w.setCols = (c: any) => { setCols(() => c); flush() }
  const G: any = SpreadsheetGrid
  const L = logged(init)
  const rest = () => { const { noLog, columns, rows, noRowsChange, noKey, before, ...r } = p(); return r }
  const fixed: any = {}
  if (!init.noRowsChange) fixed.onRowsChange = (r: any) => { w.log.push(['onRowsChange', r.length]); setRows(() => r) }
  if (!init.noKey) fixed.rowKeyGetter = (r: any) => r.id
  return <div><input id="before" /><button id="bb">b</button><div style={init.box ?? {}}><G ref={(h: any) => { w.grid = h }} rows={rows()} columns={cols()}
    {...fixed} onColumnsChange={(c: any) => { w.log.push(['onColumnsChange', c.map((x: any) => x.key)]); setCols(() => c) }}
    {...rest()} {...L} /></div><input id="after" /></div>
}
w.mount = (src: string) => { dispose?.(); w.log.length = 0; const make = new Function('h', 'return (' + src + ')'); dispose = render(() => <App make={make} />, document.getElementById('root')!); flush() }
w.unmount = () => dispose()
w.ready = true