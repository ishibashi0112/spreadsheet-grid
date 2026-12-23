import { render } from '@solidjs/web'
import { isPending, createMemo, createSignal, onSettled, Loading } from 'solid-js'
import { SpreadsheetGrid } from 'GRID'
import 'GRIDCSS'
const w = window as any; const q = new URLSearchParams(location.search); const c = q.get('case')
const make = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `商品 ${i + 1}`, qty: i, due: '2026-12-01' }))
const cols: any[] = [{ key: 'name', title: '品名', width: 160, editor: { type: 'text' } }, { key: 'qty', title: '数量', width: 100, editor: { type: 'number' } }]
const dcols = [...cols, { key: 'due', title: '納期', width: 120, editor: { type: 'date' } }]
const [rows, setRows] = createSignal<any[]>(make(c === 'few' ? 3 : 100)); w.rows = () => rows()
let grid: any; w.grid = () => grid
const key = (r: any) => r.id
function Ref() { onSettled(() => { grid!.scrollToBottom(); w.done = true }); return <SpreadsheetGrid ref={grid} rows={rows()} onRowsChange={setRows} columns={dcols} rowKeyGetter={key} height={300} /> }
function Few() { return <><SpreadsheetGrid rows={rows()} onRowsChange={setRows} columns={dcols} rowKeyGetter={key} /><p id="below">下</p></> }
function Valid() { return <SpreadsheetGrid ref={grid} rows={rows()} onRowsChange={setRows} columns={cols} rowKeyGetter={key} height={300} editMode="row" trackChanges validateRow={(r: any) => (r.name ? undefined : { name: '必須です' })} /> }
function Cell() { return <SpreadsheetGrid ref={grid} rows={rows()} onRowsChange={setRows} columns={cols} rowKeyGetter={key} height={300} validateRow={(r: any) => (r.name ? undefined : { name: '必須です' })} /> }
const ds = { getRows: async (p: any) => { w.calls = (w.calls || 0) + 1; return { rows: make(100).slice(p.startRow ?? 0, p.endRow ?? 100), rowCount: 100, totalRowCount: 100 } } }
function Ssrm() { return <SpreadsheetGrid ref={grid} dataSource={ds as any} columns={cols} rowKeyGetter={key} height={300} /> }
function Async() { const r = createMemo(async () => { await new Promise((z) => setTimeout(z, 1500)); w.rowsAt = performance.now(); return make(100) }); return <Loading fallback={<p>待ち</p>}><SpreadsheetGrid rows={r()} columns={dcols} rowKeyGetter={key} height={300} /></Loading> }
const slow = async () => { await new Promise((z) => setTimeout(z, 1500)); w.rowsAt = performance.now(); return make(100) }
const G = (p: any) => <SpreadsheetGrid rows={p.r()} columns={p.props ? cols : dcols} rowKeyGetter={key} height={300} totalRow={p.props} pagination={p.props} />
// a2: signal(関数)で非同期 / a3: 合計行とページ送り / a4: 同じ Loading の中で isPending も読む
function A2() { const [r] = createSignal<any[]>(slow as any); return <Loading fallback={<p>待ち</p>}><G r={r} /></Loading> }
function A3() { const r = createMemo(slow); return <Loading fallback={<p>待ち</p>}><G r={r} props /></Loading> }
function A4() { const r = createMemo(slow); return <Loading fallback={<p>待ち</p>}><span>{isPending(() => r()) ? '取り直し中' : ''}</span><G r={r} /></Loading> }
function A5() { const r = createMemo(slow); return <Loading fallback={<p>待ち</p>}><p>{r().length} 件</p><G r={r} /></Loading> }
const C: any = { a2: A2, a3: A3, a4: A4, a5: A5, ref: Ref, few: Few, valid: Valid, cell: Cell, ssrm: Ssrm, async: Async }
const X = C[c!]; render(() => <X />, document.getElementById('app')!)
