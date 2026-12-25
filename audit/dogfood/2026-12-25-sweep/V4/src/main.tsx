import * as React from 'react'
import { Activity, Component, StrictMode, Suspense, startTransition, use, useDeferredValue, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { SpreadsheetGrid, type SpreadsheetGridHandle, type SpreadsheetGridProps } from '@ishibashi0112/spreadsheet-grid'
import '@ishibashi0112/spreadsheet-grid/style.css'
import { cols, mk, type Row } from './data'
const W = window as any
const q = new URLSearchParams(location.search)
const s = q.get('s') ?? 'basic'
W.__ev = []; W.__h = {}; W.__r = {}; W.__set = {}; W.React = React; W.flushSync = flushSync; W.startTransition = startTransition
W.__mk = mk; W.__cols = cols
const log = (id: string, t: string, d?: unknown) => W.__ev.push([id, t, d])
export function G({ id, n = 50, extra = {}, init }: { id: string; n?: number; extra?: Partial<SpreadsheetGridProps<Row>>; init?: Row[] }) {
  const [rows, setRows] = useState(() => init ?? mk(n, id))
  const ref = useRef<SpreadsheetGridHandle<Row>>(null)
  const [p, setP] = useState<Partial<SpreadsheetGridProps<Row>>>({})
  React.useEffect(() => { W.__h[id] = ref.current; W.__r[id] = rows; W.__set[id] = setRows; W.__set[id + 'P'] = setP; W.__ref = W.__ref || {}; W.__ref[id] = ref })
  return <SpreadsheetGrid<Row> ref={ref} rows={rows} columns={cols} rowKeyGetter={(r) => r.id} height={300}
    onRowsChange={(r) => { log(id, 'rows'); setRows(r) }} onActiveCellChange={(c: any) => log(id, 'active', c && [c.rowKey, c.columnKey])}
    fillHandle find={{ replace: true }} enableContextMenu="standard" totalRow showRowNumbers {...(extra as any)} {...(p as any)} />
}
class EB extends Component<{ children: ReactNode; onE?: (e: any) => void }, { e: any }> {
  state = { e: null as any }
  static getDerivedStateFromError(e: any) { return { e } }
  componentDidCatch(e: any) { log('eb', 'caught', String(e?.message ?? e)) }
  render() { return this.state.e ? <div data-eb>壊れました <button onClick={() => this.setState({ e: null })}>再試行</button></div> : this.props.children }
}
const S: Record<string, () => ReactNode> = {
  basic: () => <G id="a" />,
  two: () => <><input id="before" /><G id="a" /><input id="mid" /><G id="b" /><textarea id="after" /></>,
  many: () => <>{Array.from({ length: Number(q.get('n') ?? 12) }, (_, i) => <G key={i} id={'g' + i} n={30} />)}</>,
  activity: () => { const [on, setOn] = useState(true); W.__on = setOn; const ex = JSON.parse(q.get('x') ?? '{}'); return <><input id="before" /><Activity mode={on ? 'visible' : 'hidden'}><G id="a" n={500} extra={ex} /></Activity></> },
  hide: () => { const [on, setOn] = useState(true); W.__on = setOn; return <><input id="before" /><div style={{ display: on ? 'block' : 'none' }}><G id="a" n={500} /></div></> },
  suspense: () => {
    const [pr, setPr] = useState<Promise<number> | null>(null); W.__suspend = () => { let r: any; const p = new Promise<number>((x) => (r = x)); setPr(p); W.__resume = () => r(1) }
    const Child = useMemo(() => function C({ p }: any) { const v = p ? use(p) : 0; return <span data-c>{String(v)}</span> }, [])
    return <><input id="before" /><Suspense fallback={<div data-fb>待ち</div>}><G id="a" n={500} /><Child p={pr} /></Suspense></>
  },
  nested: () => <G id="o" n={20} extra={{ height: 600, detailRow: { height: 320, defaultExpanded: undefined, render: ({ row }: any) => <div style={{ padding: 8 }}><G id={'in-' + row.id} n={10} extra={{ height: 280, cellNotes: undefined }} /></div> } as any, cellNotes: [], onCellNotesChange: (n: any) => log('o', 'notes', n) }} />,
  cellgrid: () => <G id="o" n={6} extra={{ height: 700, getRowHeight: () => 200, columns: [cols[0], cols[1], { key: 'sub', title: '中の表', width: 600, renderCell: ({ row }: any) => <div style={{ height: 180, width: 580 }}><G id={'in-' + row.id} n={10} extra={{ height: 180 }} /></div> } as any, cols[3]] }} />,
  throwcell: () => { const [bad, setBad] = useState<string | null>(null); W.__bad = setBad; const c = useMemo(() => cols.map((x) => x.key === 'note' ? { ...x, renderCell: ({ row }: any) => { if (row.id === bad) throw new Error('セルが壊れた'); return <b>{row.note}</b> } } : x), [bad]); return <><EB><G id="a" n={500} extra={{ columns: c as any }} /></EB><G id="b" /></> },
  key: () => { const [k, setK] = useState(0); W.__key = setK; return <G key={k} id="a" n={500} /> },
  win: () => { const [w, setW] = useState<any>(null); W.__open = () => { const x = window.open('', 'v4', 'width=1000,height=700')!; for (const e of document.querySelectorAll('style,link[rel=stylesheet]')) x.document.head.appendChild(e.cloneNode(true)); W.__w = x; setW(x) }; W.__closeW = () => { W.__w.close(); setW(null) }; return w ? createPortal(<><input id="before" /><G id="a" n={500} /></>, w.document.body) : <p>none</p> },
  dialog: () => { const d = useRef<HTMLDialogElement>(null); W.__dlg = d; return <><G id="b" /><dialog ref={d} style={{ width: 900 }} onCancel={() => log('dlg', 'cancel')} onClose={() => log('dlg', 'close')}><G id="a" /></dialog></> },
  fs: () => <div id="fs" style={{ background: '#fff', height: 500 }}><G id="a" n={500} extra={{ height: '100%' as any, ...(q.get('pc')==='fn' ? { popupContainer: (g: any) => document.fullscreenElement?.contains(g) ? document.fullscreenElement : null } : q.get('pc')==='el' ? { popupContainer: (g: any) => g.parentElement } : {}) } as any} /></div>,
  cv: () => <><div style={{ contentVisibility: 'auto', containIntrinsicSize: '300px' } as any}><G id="a" n={500} /></div>{Array.from({ length: 10 }, (_, i) => <div key={i} style={{ contentVisibility: 'auto', containIntrinsicSize: '300px' } as any}><G id={'c' + i} n={500} /></div>)}</>,
  cvh: () => { const [on, setOn] = useState(true); W.__on = setOn; return <><input id="before" /><div style={{ contentVisibility: on ? 'visible' : 'hidden', height: 320 } as any}><G id="a" n={500} /></div></> },
  scale: () => <div style={{ transform: q.get('z') ? undefined : `scale(${q.get('v') ?? 0.8})`, transformOrigin: '0 0', zoom: q.get('z') ?? undefined } as any}><G id="a" n={500} extra={{ enableRowDrag: q.has('rd'), columnDragMotion: (q.get('cm') ?? 'ghost') as any }} /></div>,
  ov: () => <div id="ov" style={{ width: 400, height: 200, overflow: 'auto', border: '1px solid red' }}><div style={{ height: 150 }} /><div style={{ width: 900 }}><G id="a" n={500} /></div><div style={{ height: 600 }} /></div>,
  rtl: () => <div dir="rtl"><G id="a" n={500} extra={{ enableRowDrag: q.has('rd') }} /></div>,
  small: () => <div style={{ width: Number(q.get('w') ?? 60) }}><G id="a" n={500} extra={{ height: Number(q.get('h') ?? 40), pagination: q.has('pg') || undefined, headerFilters: q.has('hf') || undefined }} /></div>,
  defer: () => { const [rows, setRows] = useState(() => mk(5000)); const [c, setC] = useState(cols); const d = useDeferredValue(rows); const dc = useDeferredValue(c); const ref = useRef<any>(null); W.__setRows = setRows; W.__setC = setC; W.__rows = rows; W.__drows = d; React.useEffect(() => { W.__h.a = ref.current; W.__r.a = rows }); return <SpreadsheetGrid<Row> ref={ref} rows={d} columns={dc} rowKeyGetter={(r) => r.id} height={400} onRowsChange={(r) => { log('a', 'rows'); setRows(r) }} find /> },
  // 保存の間は async の遷移(React 19 の Action)。sv=ms で保存の長さ、opt で useOptimistic
  act: () => { const [rows, setRows] = useState(() => mk(Number(q.get('n') ?? 50))); const [opt, setOpt] = React.useOptimistic(rows); const ref = useRef<any>(null); const ms = Number(q.get('sv') ?? 600); const m = q.get('m') ?? 'act'; React.useEffect(() => { W.__h.a = ref.current; W.__r.a = rows });
    const on = (r: Row[]) => { log('a', 'rows'); if (m === 'act') startTransition(async () => { setRows(r); await new Promise((x) => setTimeout(x, ms)) }); else if (m === 'opt') startTransition(async () => { setOpt(r); await new Promise((x) => setTimeout(x, ms)); startTransition(() => setRows(r)) }); else if (m === 'await') setTimeout(() => setRows(r), ms); else if (m === 'tr') startTransition(() => setRows(r)) }
    return <SpreadsheetGrid<Row> ref={ref} rows={m === 'opt' ? opt : rows} columns={cols} rowKeyGetter={(r) => r.id} height={400} onRowsChange={on} /> },
  trans: () => { const [rows, setRows] = useState(() => mk(5000)); const ref = useRef<any>(null); W.__setRows = setRows; React.useEffect(() => { W.__h.a = ref.current; W.__r.a = rows }); return <SpreadsheetGrid<Row> ref={ref} rows={rows} columns={cols} rowKeyGetter={(r) => r.id} height={400} onRowsChange={(r) => { log('a', 'rows'); startTransition(() => setRows(r)) }} find /> },
}
const el = document.getElementById('root')!
const App = S[s]
const strict = q.get('strict') !== '0'
const root = createRoot(el, { onUncaughtError: (e: any) => W.__ev.push(['root', 'uncaught', String(e?.message)]) })
W.__root = root
const tree = <App />
root.render(strict ? <StrictMode>{tree}</StrictMode> : tree)