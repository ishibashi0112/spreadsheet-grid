import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react'; import { useQuery, useQueryClient } from '@tanstack/react-query'; import { useSearchParams } from 'react-router';
import { SpreadsheetGrid, type GridChanges, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { post } from './orders';
export type Item = { id: string; name: string; qty: number | null; price: number | null; memo: string; rev: number };
const W = window as any;
const columns: GridColumn<Item>[] = [
  { key: 'id', title: 'ID', width: 100, readOnly: true }, { key: 'name', title: '品名', width: 180, editable: true, filterType: 'text' },
  { key: 'qty', title: '数量', width: 100, editable: true, editor: { type: 'number', min: 0 }, filterType: 'number' }, { key: 'price', title: '単価', width: 100, editable: true, editor: { type: 'number' } }, { key: 'memo', title: '備考', width: 200, editable: true } ];
let seq = 0;
export function ItemsPage() {
  const [sp] = useSearchParams(); const mode = sp.get('mode') ?? 'state'; const auto = !sp.has('manual'); const local0 = !['query', 'noshare'].includes(mode); const poll = Number(sp.get('poll') ?? 0); const editMode = (sp.get('edit') as 'row') ?? undefined;
  const client = useQueryClient(); const ref = useRef<SpreadsheetGridHandle<Item>>(null); useEffect(() => { W.grid = ref.current; });
  const seen = useRef(-1); // 最後に見たサーバーの版(古い応答を捨てる)
  const fetchItems = async () => (async (r: Response) => { if (!r.ok) throw new Error('get ' + r.status); return r.json(); })(await fetch('/api/items')) as Promise<{ items: Item[]; itemVer: number }>;
  // --- 行の持ち方 ---
  const [stRows, setStRows] = useState<Item[]>([]);
  const local = useQuery<Item[]>({ queryKey: ['local-items'], queryFn: async () => { const r = await fetchItems(); seen.current = r.itemVer; return r.items; }, enabled: !local0, staleTime: Infinity, structuralSharing: mode !== 'noshare' });
  const rows = local0 ? stRows : (local.data ?? EMPTY);
  const setRows = useCallback((next: Item[]) => { (W.tr ??= []).push(['rows', performance.now() | 0, next.length]); if (mode === 'copy') setStRows(next.map((r) => ({ ...r }))); else if (mode === 'shell') setStRows([...next]); else if (mode === 'trans') startTransition(() => setStRows(next)); else if (mode === 'late') setTimeout(() => setStRows(next), 5); else if (mode === 'latecopy') setTimeout(() => setStRows([...next]), 5); else if (local0) setStRows(next); else client.setQueryData(['local-items'], next); }, [mode, client]);
  const server = useQuery({ queryKey: ['server-items'], queryFn: fetchItems, enabled: local0 || poll > 0, refetchInterval: poll || false, refetchOnWindowFocus: true });
  useEffect(() => { const d = server.data; if (!d || d.itemVer < seen.current) return; const first = seen.current < 0; seen.current = d.itemVer; if (first) setStRows(d.items); else ref.current?.applyRows(d.items, { asSaved: true }); }, [server.data]);
  // --- SSE ---
  useEffect(() => { if (!sp.has('sse')) return; const es = new EventSource('/api/stream'); es.onmessage = (e) => { const m = JSON.parse(e.data); merge(m.rows, m.removed); }; return () => es.close(); }, []);
  const revs = useRef(new Map<string, number>());
  const merge = (returned: Item[], removed: string[] = []) => { (W.tr ??= []).push(['merge', performance.now() | 0, JSON.stringify(returned.map((x) => [x.id, x.rev]))]); const by = new Map(returned.filter((r) => (revs.current.get(r.id) ?? -1) < r.rev).map((r) => [r.id, r])); for (const r of by.values()) revs.current.set(r.id, r.rev); const rm = new Set(removed); if (!by.size && !rm.size) return; ref.current?.applyRows((prev) => prev.filter((r) => !rm.has(r.id)).map((r) => by.get(r.id) ?? r), { asSaved: true }); };
  // --- 保存 ---
  const [st, setSt] = useState({ n: 0, state: 'idle' }); const timer = useRef<any>(0); const busy = useRef(false);
  const save = useCallback(async () => { const g = ref.current; if (!g || busy.current) return; const ch = g.getChanges() as GridChanges<Item>; if (!ch.rowCount && !ch.addedCount && !ch.removedCount) return; busy.current = true; setSt((s) => ({ ...s, state: 'saving' })); const mine = ++seq; (W.tr ??= []).push(['send', performance.now() | 0, JSON.stringify({ a: ch.added?.map((x) => x.rowKey), u: ch.rows.map((x) => [x.rowKey, x.columnKeys.map((k) => [k, (x.row as any)[k]])]), d: ch.removed?.map((x) => x.rowKey) })]);
    try { const r = await post('/api/items/save', { insert: ch.added?.map((a) => a.row) ?? [], update: ch.rows.map((c) => ({ id: c.rowKey, values: Object.fromEntries(c.columnKeys.map((k) => [k, (c.row as any)[k]])) })), delete: ch.removed?.map((x) => x.rowKey) ?? [] }); (W.tr ??= []).push(['resp', performance.now() | 0, JSON.stringify(r.saved.map((x: any) => [x.id, x.name, x.rev]))]); g.markChangesSaved(ch); W.tr.push(['aft', performance.now() | 0, JSON.stringify((({ rows, added, removed }) => ({ u: rows.map((x) => x.rowKey), a: added?.map((x) => x.rowKey), d: removed?.map((x) => x.rowKey) }))(g.getChanges() as any))]); seen.current = Math.max(seen.current, r.itemVer); merge(r.saved); setSt((s) => ({ ...s, state: 'idle' })); } catch (e) { (W.saveErr ??= []).push(String(e)); setSt((s) => ({ ...s, state: 'error' })); }
    finally { busy.current = false; void mine; if (auto) schedule(); } }, []);
  const schedule = () => { clearTimeout(timer.current); timer.current = setTimeout(() => void save(), 300); }; W.save = save; W.busy = () => busy.current;
  const validateRow = useCallback((r: Item) => (r.name === '禁止' ? { name: '使えない名前です' } : undefined), []);
  const onDraft = useRef(0);
  return <><p id="st">{st.state} 未保存 {st.n}</p><SpreadsheetGrid<Item> ref={ref} rows={rows} onRowsChange={setRows} columns={columns} rowKeyGetter={rk} height={480} trackChanges={{ rows: true }} newRow createRow={() => ({ id: 'N' + ++onDraft.current + '-' + Math.random().toString(36).slice(2, 7), name: '', qty: null, price: null, memo: '', rev: 0 })} validateRow={validateRow} editMode={editMode} {...(useLoad() as any)} enableContextMenu="standard" fillHandle
    onUndoRedoStateChange={(s) => (W.undoState = s)} onChangesChange={(c) => { (W.tr ??= []).push(['cc', performance.now() | 0, JSON.stringify(c)]); setSt((s) => ({ ...s, n: c.rowCount + (c.addedCount ?? 0) + (c.removedCount ?? 0) })); if (auto) schedule(); }} /></>;
}
const useLoad = () => { const [p, s] = useState(W.itemProps ?? {}); W.setItemProps = s; return p; };
const EMPTY: Item[] = []; const rk = (r: Item) => r.id;