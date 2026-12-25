import { Loading, Show, createSignal, createStore, flush, reconcile, refresh, snapshot, type Component } from 'solid-js'
import { render } from '@solidjs/web'
import * as SG from '@ishibashi0112/spreadsheet-grid-solid'
import { SpreadsheetGrid as Lazy } from '@ishibashi0112/spreadsheet-grid-solid/lazy'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
import { makeRow, makeRows, type Row } from './data'
import { Proc, S, setS } from './proc'
const q = new URLSearchParams(location.search)
const feats: Record<string, any> = {}
for (const [k, v] of Object.entries(SG)) if (/Feature$/.test(k)) feats[k.slice(0, -7)] = v
const G = (q.get('impl') === 'lite' ? SG.createSpreadsheetGrid({ features: feats as any }) : q.get('impl') === 'lazy' ? Lazy : SG.SpreadsheetGrid) as Component<any>
const n = Number(q.get('n') ?? 40)
const T: any = ((window as any).T = { log: [], flush, S, setS, makeRow, makeRows })
if (q.has('sw')) setS(JSON.parse(q.get('sw')!))
const baseline = makeRows(n).map((r) => (r.id % 9 === 0 ? { ...r, name: r.name + '旧' } : r)).concat(makeRow(9001), makeRow(9002)).filter((r) => r.id !== 4)
function Host(props: { rows: Row[]; onRows: (n: Row[]) => void }) {
  const [clone, setClone] = createSignal<any>(null)
  T.cloneBag = null
  T.mountClone = (h?: number) => { const st = T.grid.getState(); const b: any = { log: [], h }; T.cloneBag = b; setClone({ state: structuredClone(st), order: T.order(), notes: T.notes(), bag: b }); flush() }
  T.unmountClone = () => { setClone(null); flush() }
  return <>
    <div id="main" style={{ width: '1100px' }}><Proc G={G} rows={props.rows} onRows={props.onRows} bag={T} baseline={baseline} /></div>
    <Show when={clone()} keyed>{(c: any) => <div id="clone" style={{ width: '1100px' }}><Proc G={G} rows={props.rows} onRows={() => {}} clone={c} bag={c.bag} baseline={baseline} /></div>}</Show>
  </>
}
function Sig() { const [rows, setRows] = createSignal<Row[]>(makeRows(n)); Object.assign(T, { rows, setRows: (f: any) => setRows(f) }); return <Host rows={rows()} onRows={(x) => setRows(x)} /> }
function Sto() { const [st, set] = createStore<{ rows: Row[] }>({ rows: makeRows(n) }); const put = (x: Row[]) => set((s) => { reconcile(x, 'id')(s.rows) }); Object.assign(T, { rows: () => snapshot(st.rows), setRows: (f: any) => put(typeof f === 'function' ? f(snapshot(st.rows)) : f), setStore: set }); return <Host rows={st.rows} onRows={put} /> }
let server = makeRows(n)
function Asy() { const [rows, setRows] = createSignal<Row[]>(async () => { await new Promise((r) => setTimeout(r, 30)); return server }); Object.assign(T, { rows, setRows: (f: any) => setRows(f), refetch: () => { server = rows(); refresh(rows) } }); return <Loading fallback={<p>…</p>}><Host rows={rows()} onRows={(x) => { server = x; setRows(x) }} /></Loading> }
function App() {
  const [show, setShow] = createSignal(true); T.setShow = setShow
  const src = q.get('src') ?? 'signal'
  return <main><input id="out" /><Show when={show()}>{src === 'store' ? <Sto /> : src === 'async' ? <Asy /> : <Sig />}</Show></main>
}
T.dispose = render(() => <App />, document.getElementById('root')!)