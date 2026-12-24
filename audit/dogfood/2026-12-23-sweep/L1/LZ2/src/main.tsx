import { Component, StrictMode, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid/lazy';
import '@ishibashi0112/spreadsheet-grid/style.css';

export type Row = { id: number; name: string; qty: number; day: string; kind: string; parent: number | null; section?: boolean };
const mk = (n: number): Row[] => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `品目 ${i + 1}`, qty: (i * 7) % 100, day: '2026-12-' + String((i % 28) + 1).padStart(2, '0'), kind: ['A', 'B', 'C'][i % 3], parent: i % 5 === 0 ? null : i - (i % 5) + 1 }));
const cols: GridColumn<Row>[] = [
  { key: 'id', title: 'ID', width: 70, readOnly: true },
  { key: 'name', title: '品名', width: 200, editor: { type: 'text' } },
  { key: 'qty', title: '数', width: 90, editor: { type: 'number' } },
  { key: 'kind', title: '区分', width: 100, editor: { type: 'select', options: ['A', 'B', 'C'].map((v) => ({ label: v, value: v })) } },
];
type H = SpreadsheetGridHandle<Row>;
const w = window as any;
w.log = [];
const log = (...a: unknown[]) => w.log.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
const q = new URLSearchParams(location.search);
const key = (r: Row) => r.id;
class Boundary extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e) }; }
  render() { return this.state.e ? <div id="crashed">{this.state.e}</div> : this.props.children; }
}
const useRows = (n = 200) => useState(() => mk(n));

// 1. 描いた直後の useEffect で ref を使う(「!」と「?.」)
function RefBang() { const [rows, set] = useRows(); const ref = useRef<H>(null);
  useEffect(() => { ref.current!.selectCell(2, 1); }, []);
  return <SpreadsheetGrid ref={ref} rows={rows} onRowsChange={set} columns={cols} rowKeyGetter={key} find height={300} />; }
function RefOpt() { const [rows, set] = useRows(); const ref = useRef<H>(null);
  useEffect(() => { log('ref', ref.current ? 'あり' : 'null'); ref.current?.selectCell(2, 1); ref.current?.focus(); ref.current?.applyState({ sort: [{ key: 'qty', direction: 'desc' }] } as any); }, []);
  return <SpreadsheetGrid ref={ref} rows={rows} onRowsChange={set} columns={cols} rowKeyGetter={key} find height={300} />; }
// ref を関数で(ドキュメントの勧め)
function RefFn() { const [rows, set] = useRows();
  const cb = useMemo(() => { let done = false; return (h: H | null) => { log('refFn', h ? 'handle' : 'null'); if (h && !done) { done = true; h.selectCell(2, 1); h.focus(); } }; }, []);
  return <SpreadsheetGrid ref={cb as any} rows={rows} onRowsChange={set} columns={cols} rowKeyGetter={key} find height={300} />; }
// 保存した状態の復元(initialState)とページ
function Init() { const [rows, set] = useRows(); const ref = useRef<H>(null); w.ref = ref;
  return <SpreadsheetGrid ref={ref} rows={rows} onRowsChange={set} columns={cols} rowKeyGetter={key} find pagination initialState={{ sort: [{ key: 'qty', direction: 'desc' }], page: 1, columnWidths: { name: 260 } } as any}
    onSortChange={(s: any) => log('onSortChange', s)} onFiltersChange={(s: any) => log('onFiltersChange', s)} onPageChange={(p: any) => log('onPageChange', p)} height={300} />; }
// 描いた直後に効く購読(useEffect で DOM / window)と、画面を離れるときに getState を保存
function Save() { const [on, setOn] = useState(true); return <><button id="off" onClick={() => setOn(false)}>閉じる</button>{on && <SaveIn />}</>; }
function SaveIn() { const [rows, set] = useRows(); const ref = useRef<H>(null);
  useLayoutEffect(() => { const h = ref.current; return () => { const s = h?.getState() ?? null; log('保存', s); }; }, []);
  return <SpreadsheetGrid ref={ref} rows={rows} onRowsChange={set} columns={cols} rowKeyGetter={key} find height={300} initialState={{ sort: [{ key: 'qty', direction: 'desc' }] } as any} />; }
// 読み込み中に親が rows を替える / 数を増やす
function Live() { const [rows, set] = useRows(3); useEffect(() => { const t = setInterval(() => set((r) => [...r, { ...mk(1)[0], id: r.length + 1, name: '追加 ' + (r.length + 1) }]), 50); setTimeout(() => clearInterval(t), 1500); return () => clearInterval(t); }, []);
  return <><SpreadsheetGrid rows={rows} onRowsChange={set} columns={cols} rowKeyGetter={key} totalRow find /><div id="after">表の下の文</div></>; }
// 高さ
function Height() { const n = +(q.get('n') ?? 5); const [rows, set] = useRows(n); const h = q.get('h'); const mh = q.get('mh');
  const c = useMemo(() => cols.map((x) => (x.key === 'qty' ? { ...x, aggFunc: 'sum' as const } : x)), []);
  const f = q.get('f') ?? 'totalRow'; const p: any = { totalRow: { totalRow: true }, pinned: { pinnedTopRows: mk(2) }, groups: { columnGroups: [{ key: 'g', title: 'まとまり', children: ['name', 'qty'] }] }, headerFilters: { headerFilters: true }, pagination: { pagination: { pageSize: 20 } }, rowHeight: { getRowHeight: () => 60 }, autoHeight: { autoHeight: true }, find: { find: true }, newRow: { newRow: true } }[f];
  return <><SpreadsheetGrid rows={rows} onRowsChange={set} columns={c} rowKeyGetter={key} {...p} {...(h ? { height: /^\d+$/.test(h) ? +h : h } : {})} {...(mh ? { maxHeight: +mh } : {})} /><div id="after">表の下の文</div></>; }
// 5 つの表
function Five() { const [rows, set] = useRows(); const c = { rows, onRowsChange: set, columns: cols, rowKeyGetter: key, height: 120 } as const;
  return <><SpreadsheetGrid {...c} find /><SpreadsheetGrid {...c} pagination /><SpreadsheetGrid {...c} totalRow /><SpreadsheetGrid {...c} fillHandle /><SpreadsheetGrid {...c} /></>; }
// タブ・ダイアログ
function Tab() { const [t, setT] = useState(0); const [rows, set] = useRows(); const dlg = useRef<HTMLDialogElement>(null); const [open, setOpen] = useState(false); const ref = useRef<H>(null);
  useEffect(() => { if (open) { dlg.current!.showModal(); } }, [open]);
  return <><button id="t0" onClick={() => setT(0)}>A</button><button id="t1" onClick={() => setT(1)}>B</button><button id="dlg" onClick={() => setOpen(true)}>ダイアログ</button>
    {t === 0 ? <SpreadsheetGrid key="a" rows={rows} onRowsChange={set} columns={cols} rowKeyGetter={key} height={300} /> : <SpreadsheetGrid key="b" ref={ref} rows={rows} onRowsChange={set} columns={cols} rowKeyGetter={key} height={300} fillHandle find enableContextMenu="standard" />}
    {open && <dialog ref={dlg} onClose={() => setOpen(false)}><SpreadsheetGrid rows={rows} onRowsChange={set} columns={cols} rowKeyGetter={key} height={300} cellNotes={[]} onCellNotesChange={() => {}} enableContextMenu="standard" /><button id="close" onClick={() => dlg.current!.close()}>閉じる</button></dialog>}</>; }
// 途中で足す
function Add() { const [rows, set] = useRows(); const ref = useRef<H>(null); w.ref = ref; const [p, setP] = useState<any>({}); w.add = (x: any) => setP((o: any) => ({ ...o, ...x }));
  const [grp, setGrp] = useState(false); w.grp = setGrp; const c = useMemo(() => cols.map((x) => (grp && x.key === 'kind' ? { ...x, rowGroup: true } : x)), [grp]);
  return <><button id="find" onClick={() => { setP((o: any) => ({ ...o, find: true })); setTimeout(() => ref.current!.openFind('品目 1'), 0); }}>検索を開く</button><SpreadsheetGrid ref={ref} rows={rows} onRowsChange={(r: any) => { log('onRowsChange'); set(r); }} columns={c} rowKeyGetter={key} height={300} {...p} /></>; }
// 読み込みに失敗したとき、正しさに関わる機能
function Fail() { const f = q.get('f')!; const [rows, set] = useState(() => f === 'labelRow' ? [{ ...mk(1)[0], id: -1, name: '見出し', section: true }, ...mk(10)] : mk(20)); const ref = useRef<H>(null); w.ref = ref; w.rows = () => rowsRef.current; const rowsRef = useRef(rows); rowsRef.current = rows;
  const p: any = {
    changeTracking: { trackChanges: true, onChangesChange: (c: any) => log('onChangesChange', c.cellCount) },
    rowEdit: { editMode: 'row', validateRow: (r: Row) => (r.qty > 50 ? '数は 50 まで' : null) },
    validateRow: { validateRow: (r: Row) => (r.qty > 50 ? '数は 50 まで' : null) },
    treeData: { treeData: { getParentKey: (r: Row) => r.parent, column: 'name' } },
    labelRow: { labelRow: { isLabelRow: (r: Row) => !!r.section, getLabel: (r: Row) => r.name } },
    pagination: { pagination: { pageSize: 5 } }, newRow: { newRow: true }, totalRow: { totalRow: true }, cellNotes: { cellNotes: [], onCellNotesChange: () => {} },
    serverSide: { rows: undefined, dataSource: ds }, contextMenu: { enableContextMenu: 'standard' },
  }[f];
  if (f === 'none') w.none = 1;
  return <><SpreadsheetGrid ref={ref} rows={rows} onRowsChange={(r: any) => { log('onRowsChange'); set(r); }} columns={f === 'editors' ? edCols : cols} rowKeyGetter={key} height={300} {...p} /></>; }
const ds: any = { initialRowCount: 100, getRows: async (x: any) => { log('getRows', x.startIndex); return { rows: mk(100).slice(x.startIndex, x.endIndex), totalRowCount: 100 }; }, updateRows: async () => ({}) };
const edCols: any[] = [...cols.slice(0, 2), { key: 'day', title: '日付', width: 130, editor: { type: 'date' } }, { key: 'kind', title: '区分', width: 140, editor: { type: 'select', search: true, options: ['A', 'B', 'C'].map((v) => ({ label: '区分' + v, value: v })) } }, { key: 'qty', title: '時刻', width: 100, editor: { type: 'time' } }];
// ガイド editing.mdx の書き方(フィードの差分を applyRows の関数の形で)
function Feed() { const [rows, setRows] = useRows(5); const gridRef = useRef<H>(null); w.names = () => rows.map((r) => r.qty);
  useEffect(() => { const send = (d: Record<number, number>) => { log('届いた', d, gridRef.current ? '' : 'ref が null'); gridRef.current?.applyRows((prev) => prev.map((r) => (d[r.id] === undefined ? r : { ...r, qty: d[r.id] })), { undoable: false }); };
    const t = [setTimeout(() => send({ 1: 111 }), 0), setTimeout(() => send({ 2: 222 }), 60), setTimeout(() => send({ 3: 333 }), 1500)]; return () => t.forEach(clearTimeout); }, []);
  return <SpreadsheetGrid ref={gridRef} rows={rows} onRowsChange={setRows} rowKeyGetter={key} columns={cols} find />; }
// ガイド large-data.mdx の書き方(末尾を追う)
function Follow() { const [rows] = useRows(300); const gridRef = useRef<H>(null); const followRef = useRef(true); w.ref = gridRef;
  useEffect(() => { if (followRef.current) gridRef.current?.scrollToBottom(); }, [rows]);
  return <SpreadsheetGrid ref={gridRef} rows={rows} rowKeyGetter={key} columns={cols} height={300} find />; }
// 1 回だけ mount で測る・DOM を触る
function Dom() { const [rows] = useRows(50); const box = useRef<HTMLDivElement>(null);
  useEffect(() => { log('grid の役割', box.current!.querySelector('[role=grid]') ? 'あり' : 'なし', '行', box.current!.querySelectorAll('[data-row-key]').length); const el = box.current!.querySelector('.ssg-root'); setTimeout(() => log('控えた要素が今も表か', String(!!el?.isConnected)), 1500); }, []);
  return <div ref={box}><SpreadsheetGrid rows={rows} rowKeyGetter={key} columns={cols} height={300} find /></div>; }
const C: any = { Feed, Follow, Dom,  RefBang, RefOpt, RefFn, Init, Save, Live, Height, Five, Tab, Add, Fail };
const X = C[q.get('case') ?? 'RefOpt'];
const node = <Boundary><h3 style={{ margin: 4 }}>{q.get('case')}</h3><X /></Boundary>;
createRoot(document.getElementById('root')!).render(q.get('strict') === '0' ? node : <StrictMode>{node}</StrictMode>);
