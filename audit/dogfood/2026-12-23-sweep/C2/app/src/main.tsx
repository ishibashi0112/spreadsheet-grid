import { Loading, Match, Show, Switch, createSignal, createStore, flush, isPending, reconcile, refresh, snapshot } from 'solid-js'
import { render } from '@solidjs/web'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
import './app.css'
import { makeRows, type Equip } from './data'
import { Ledger, bag, q } from './Ledger'
import { Big } from './Big'
import { accent, setAccent, setSlotMode } from './slots'

const n = Number(q.get('n') ?? 120)
Object.assign(bag, { flush, setAccent, setSlotMode, accent })

function SignalPage() {
  const [rows, setRows] = createSignal<Equip[]>(makeRows(n))
  Object.assign(bag, { rows, setRows })
  return <Ledger rows={rows()} onRows={(next) => setRows(next)} pageSize={Number(q.get('ps') ?? 50)} />
}
function StorePage() {
  const [state, setState] = createStore<{ rows: Equip[] }>({ rows: makeRows(n) })
  Object.assign(bag, { rows: () => snapshot(state.rows), setState })
  return <Ledger rows={state.rows} onRows={(next) => setState((s) => { reconcile(next, 'id')(s.rows) })} pageSize={Number(q.get('ps') ?? 50)} />
}
let server = makeRows(n)
function AsyncPage() {
  const [rows, setRows] = createSignal<Equip[]>(async () => { await new Promise((r) => setTimeout(r, Number(q.get('delay') ?? 400))); return server })
  Object.assign(bag, { rows, setRows, refetch: () => refresh(rows), touchServer: (f: (r: Equip[]) => Equip[]) => { server = f(server) }, server: () => server })
  return (
    <>
      <span data-pending>{isPending(() => rows()) ? '取り直し中' : ''}</span>
      <Loading fallback={<p data-fallback>読み込み中…</p>}>
        <Ledger rows={rows()} onRows={(next) => { server = next; setRows(next) }} />
      </Loading>
    </>
  )
}
function App() {
  const view = q.get('view') ?? 'signal'
  const [show, setShow] = createSignal(true)
  Object.assign(bag, { setShow })
  return (
    <main>
      <nav><a href="?view=signal">signal</a> <a href="?view=store">store</a> <a href="?view=async">非同期</a> <a href="?view=big">10 万行</a> <button data-toggle onClick={() => setShow((v) => !v)}>表の付け外し</button> <button data-accent onClick={() => setAccent((a) => (a === '赤' ? '青' : '赤'))}>印 {accent()}</button> <input data-outside placeholder="外の欄" /></nav>
      <Show when={show()}>
        <Switch>
          <Match when={view === 'signal'}><SignalPage /></Match>
          <Match when={view === 'store'}><StorePage /></Match>
          <Match when={view === 'async'}><AsyncPage /></Match>
          <Match when={view === 'big'}><Big /></Match>
        </Switch>
      </Show>
    </main>
  )
}
render(() => <App />, document.getElementById('root')!)
