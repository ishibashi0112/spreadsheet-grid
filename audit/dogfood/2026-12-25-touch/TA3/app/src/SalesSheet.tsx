import { createMemo, createSignal, createStore, isPending, latest, Loading, reconcile, Switch, Match } from 'solid-js'
import {
  SpreadsheetGrid as FullGrid,
  numberFormatter,
  type DetailRowRenderContext,
  type GridColumn,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid-solid'
import { createSales, type Sale, type SaleLine } from './data'
import { log, opts, probe } from './opts'

const N = opts.n || 10_000

const columns: GridColumn<Sale>[] = [
  { key: 'store', title: '店', width: 90, rowGroup: true, editable: false },
  { key: 'dept', title: '部門', width: 90, rowGroup: true, editable: false },
  { key: 'staff', title: '担当', width: 100, editor: { type: 'text' }, filterType: 'text' },
  { key: 'qty', title: '数量', width: 80, align: 'right', aggFunc: 'sum', editor: { type: 'number', min: 0 }, valueFormatter: numberFormatter() },
  { key: 'amount', title: '金額', width: 110, align: 'right', aggFunc: 'sum', editor: { type: 'number', min: 0 }, valueFormatter: numberFormatter() },
]
const lineColumns: GridColumn<SaleLine>[] = [
  { key: 'item', title: '品名', width: 110 },
  { key: 'qty', title: '個数', width: 70, align: 'right', editor: { type: 'number', min: 0, integer: true } },
  { key: 'price', title: '単価', width: 80, align: 'right', editor: { type: 'number', min: 0 } },
]

type Common = { Grid: typeof FullGrid; touch: boolean; theme: 'auto' | 'light' | 'dark' }

function Lines(props: Common & { ctx: DetailRowRenderContext<Sale>; onLines: (id: number, lines: SaleLine[]) => void }) {
  return (
    <div class="lines">
      <props.Grid<SaleLine>
        ref={(h) => {
          ;(probe.inner as Map<number, unknown>).set(props.ctx.rowKey as number, h)
        }}
        rows={props.ctx.row.lines}
        columns={lineColumns}
        onRowsChange={(next) => props.onLines(props.ctx.row.id, next)}
        rowKeyGetter={(l) => l.id}
        height={190}
        showTopBar={false}
        touch={props.touch}
        theme={props.theme}
        fillHandle
        showBottomBar={false}
        enableContextMenu="standard"
        createRow={() => ({ id: Math.floor(Math.random() * 1e9), item: '', qty: 0, price: 0 })}
      />
    </div>
  )
}
probe.inner = new Map()

function SalesGrid(props: Common & { rows: Sale[]; onRows: (next: Sale[]) => void }) {
  let grid!: SpreadsheetGridHandle<Sale>
  const putLines = (id: number, lines: SaleLine[]) => {
    log('lines', id, lines.length)
    // 入れ子の表の編集は外側の applyRows で書き戻す(外側の元に戻すに積む)
    grid.applyRows((prev) =>
      prev.map((r) =>
        r.id === id
          ? { ...r, lines, qty: lines.reduce((s, l) => s + l.qty, 0), amount: lines.reduce((s, l) => s + l.qty * l.price, 0) }
          : r,
      ),
    )
  }
  return (
    <props.Grid<Sale>
      ref={(h) => {
        grid = h
        ;(probe as Record<string, unknown>).salesGrid = h
      }}
      rows={props.rows}
      columns={columns}
      onRowsChange={(next) => {
        log('salesRows', next.length)
        props.onRows(next)
      }}
      rowKeyGetter={(r) => r.id}
      height="100%"
      theme={props.theme}
      touch={props.touch}
      fillHandle
      enableContextMenu="standard"
      totalRow
      detailRow={{
        height: 220,
        render: (ctx) => <Lines Grid={props.Grid} touch={props.touch} theme={props.theme} ctx={ctx} onLines={putLines} />,
      }}
    />
  )
}

export function SalesSheet(props: Common) {
  return (
    <Switch>
      <Match when={opts.store === 'signal'}>
        <SignalSales {...props} />
      </Match>
      <Match when={opts.store === 'store'}>
        <StoreSales {...props} />
      </Match>
      <Match when={opts.store === 'async' || opts.store === 'asyncLatest'}>
        <AsyncSales {...props} />
      </Match>
    </Switch>
  )
}

function SignalSales(props: Common) {
  const [rows, setRows] = createSignal<Sale[]>(createSales(N))
  probe.sales = { rows: () => rows(), setRows: (fn: (r: Sale[]) => Sale[]) => setRows(fn) }
  return (
    <section class="page">
      <div class="toolbar">
        <button type="button" onClick={() => setRows((r) => r.filter((x) => x.store !== '新宿店'))}>
          新宿店を外す
        </button>
      </div>
      <div class="grid-area">
        <SalesGrid {...props} rows={rows()} onRows={(next) => setRows(next)} />
      </div>
    </section>
  )
}

function StoreSales(props: Common) {
  const [state, setState] = createStore({ rows: createSales(N) })
  probe.sales = {
    rows: () => JSON.parse(JSON.stringify(state.rows)),
    push: () =>
      setState((s) => {
        s.rows.unshift({ ...createSales(1)[0]!, id: 900_001 })
      }),
  }
  return (
    <section class="page">
      <div class="toolbar">
        <button
          type="button"
          onClick={() =>
            setState((s) => {
              s.rows.unshift({ ...createSales(1)[0]!, id: 900_001 })
            })
          }
        >
          1 件足す
        </button>
      </div>
      <div class="grid-area">
        <SalesGrid
          {...props}
          rows={state.rows}
          onRows={(next) =>
            setState((s) => {
              reconcile(next, 'id')(s.rows)
            })
          }
        />
      </div>
    </section>
  )
}

function AsyncSales(props: Common) {
  const [version, setVersion] = createSignal(0)
  const [rows, setRows] = createSignal(async (): Promise<Sale[]> => {
    const v = version()
    await new Promise((r) => setTimeout(r, v === 0 ? 200 : opts.delay))
    // 取り直すたびに先頭へ 1 件足す・seed を変える(並びが 1 つずれる)
    const list = createSales(N, v)
    return v === 0 ? list : [{ ...createSales(1)[0]!, id: 800_000 + v }, ...list]
  })
  probe.sales = { rows: () => latest(rows), refetch: () => setVersion((v) => v + 1) }
  return (
    <section class="page">
      <div class="toolbar">
        <button type="button" onClick={() => setVersion((v) => v + 1)}>
          取り直す
        </button>
      </div>
      <div class="grid-area">
        <Loading fallback={<p class="hint">読み込み中…</p>}>
          <span class="hint" data-pending>
            {isPending(() => rows()) ? '更新中' : '最新'}
          </span>
          <SalesGrid
            {...props}
            rows={opts.store === 'asyncLatest' ? latest(rows) : rows()}
            onRows={(next) => setRows(next)}
          />
        </Loading>
      </div>
    </section>
  )
}
export { createMemo }
