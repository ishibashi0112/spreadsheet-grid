import { useMemo, useRef, useState, useEffect } from 'react'; import { useSearchParams } from 'react-router';
import { SpreadsheetGrid, restoreColumnsFromState, type GridColumn, type ServerSideDataSource, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
export type Order = { id: string; code: string; customer: string; status: string; qty: number; price: number; orderedAt: string; note: string; rev: number };
const W = window as any;
export const post = async (u: string, b: unknown, signal?: AbortSignal) => { const r = await fetch(u, { method: 'POST', body: JSON.stringify(b), signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
const ST = ['受注', '出荷準備', '出荷済', 'キャンセル'];
export const orderColumns: GridColumn<Order>[] = [
  { key: 'id', title: 'ID', width: 90, readOnly: true, pinned: 'left', filterType: 'text' },
  { key: 'code', title: '番号', width: 130, readOnly: true, filterType: 'text' },
  { key: 'customer', title: '得意先', width: 140, editable: true, filterType: 'text', editor: { type: 'select', options: [], search: true, loadOptions: async ({ query, signal }) => { const r = await fetch('/api/customers?q=' + encodeURIComponent(query), { signal }); if (!r.ok) throw new Error('x'); return r.json(); } } },
  { key: 'status', title: '状態', width: 110, editable: true, filterType: 'set', filterOptions: ST.map((v) => ({ value: v, label: v })), editor: { type: 'select', options: ST.map((v) => ({ value: v, label: v })) } },
  { key: 'qty', title: '数量', width: 90, editable: true, filterType: 'number', editor: { type: 'number', min: 0 }, validationMode: 'reject' },
  { key: 'price', title: '単価', width: 100, editable: true, filterType: 'numberSet', editor: { type: 'number' } },
  { key: 'orderedAt', title: '受注日', width: 120, editable: true, filterType: 'dateSet', editor: { type: 'date' } },
  { key: 'note', title: '備考', width: 200, editable: true, filterType: 'text' },
];
export const makeDs = (over: Partial<ServerSideDataSource<Order>> = {}, tag = ''): ServerSideDataSource<Order> => ({
  getRows: async ({ startIndex, endIndex, query, signal }) => { (W.reqs ??= []).push({ t: performance.now(), startIndex, endIndex, q: JSON.stringify(query), tag }); return post('/api/rows', { startIndex, endIndex, query }, signal); },
  updateRows: async ({ updates }) => { (W.ups ??= []).push(updates); return post('/api/update', { updates }); },
  ...over,
});
export function OrdersPage() {
  const [sp] = useSearchParams();
  const [o, setO] = useState<any>(() => ({ refetch: sp.get('refetch') ?? 'keep', save: sp.has('save'), rowSel: true, ...(W.initOpts ?? {}) }));
  W.setOpts = (p: any) => setO((x: any) => ({ ...x, ...p }));
  const saved = useMemo(() => { if (!o.save) return undefined; try { return JSON.parse(localStorage.getItem('orders') ?? 'null') ?? undefined; } catch { return undefined; } }, []);
  const [columns, setColumns] = useState(() => restoreColumnsFromState(orderColumns, saved));
  const [ds, setDs] = useState(() => makeDs(W.dsOver ?? { blockSize: 100 })); W.setDs = (over: any, tag: string) => setDs(makeDs(over, tag));
  const ref = useRef<SpreadsheetGridHandle<Order>>(null);
  useEffect(() => { W.grid = ref.current; W.live = ref; });
  const [n, setN] = useState(0); W.rerender = () => setN((x) => x + 1);
  return <><p>描き直し {n}</p><SpreadsheetGrid<Order> ref={ref} {...(o.props ?? {})} dataSource={ds} columns={columns} onColumnsChange={setColumns} rowKeyGetter={(r) => (o.rowKeySafe ? r?.id : r.id)}
    height={o.height ?? 480} serverSideRefetch={o.refetch} serverSideRefreshToken={o.token} headerFilters enableAdvancedFilter enableRowSelection showFilterChipBar pagination={o.pagination}
    onServerSideLoadError={(e, p) => (W.loadErr ??= []).push([String(e), p])} onServerSideWriteError={(e, p) => (W.writeErr ??= []).push([String(e), p.updates])}
    initialState={saved} onStateChange={(s) => { if (o.save) localStorage.setItem('orders', JSON.stringify(s)); (W.states ??= []).push(s); }} enableContextMenu="standard" /></>;
}