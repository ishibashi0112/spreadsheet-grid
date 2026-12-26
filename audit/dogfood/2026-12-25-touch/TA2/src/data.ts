import type { ServerSideDataSource, ServerSideQuery } from '@ishibashi0112/spreadsheet-grid/lite';

export type OrderStatus = 'new' | 'arranging' | 'shipped' | 'hold';
export type Order = { id: string; customer: string; tel: string; rep: string; orderedAt: string; dueAt: string; status: OrderStatus; amount: number; note: string };
export type Line = { id: string; kind: string; code: string; name: string; qty: number | null; allocated: number | null; price: number | null; memo: string };

const CUSTOMERS = ['丸山商店', '北斗工業', 'みなと食品', '青葉電機', '栄光堂', '大和運輸機', '富士見製作所', 'さくら薬局', '株式会社サンライズホールディングス', '中村金物'];
const REPS = ['佐藤', '鈴木', '高橋', '田中'];
const STATUSES: OrderStatus[] = ['new', 'arranging', 'shipped', 'hold'];
const day = (n: number) => new Date(Date.UTC(2026, 10, 1 + n)).toISOString().slice(0, 10);

export const db: Order[] = Array.from({ length: 2000 }, (_, i) => ({
  id: `J${String(10001 + i)}`,
  customer: CUSTOMERS[(i * 7) % CUSTOMERS.length]!,
  tel: `03-${String(1000 + ((i * 37) % 9000))}-${String(1000 + ((i * 91) % 9000))}`,
  rep: REPS[i % REPS.length]!,
  orderedAt: day(i % 40),
  dueAt: day((i % 40) + 14),
  status: STATUSES[(i * 3) % 4]!,
  amount: 1000 * (1 + ((i * 13) % 480)),
  note: i % 9 === 0 ? '午前中に納品' : '',
}));

export const server = { failRate: 0.06, failNextWrite: false, failNextRead: false, delay: [100, 400] as [number, number], calls: [] as string[], writes: [] as unknown[] };
const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const t = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('aborted', 'AbortError')); });
});
const latency = () => server.delay[0] + Math.random() * (server.delay[1] - server.delay[0]);

const text = (v: unknown) => String(v ?? '').toLowerCase();
function applyQuery(rows: Order[], query: ServerSideQuery): Order[] {
  let out = rows;
  if (query.globalText) { const q = text(query.globalText); out = out.filter((r) => Object.values(r).some((v) => text(v).includes(q))); }
  for (const [key, f] of Object.entries(query.columnFilters ?? {})) {
    const get = (r: Order) => text(r[key as keyof Order]);
    if (f.kind === 'text') out = out.filter((r) => (f.mode === 'equals' ? get(r) === text(f.value) : get(r).includes(text(f.value))));
    else if (f.kind === 'set') { const s = new Set(f.values.map(text)); out = out.filter((r) => (f.mode === 'exclude' ? !s.has(get(r)) : s.has(get(r)))); }
  }
  if (query.sort) {
    const { columnKey, direction } = query.sort as unknown as { columnKey: keyof Order; direction: 'asc' | 'desc' };
    out = [...out].sort((a, b) => (a[columnKey] < b[columnKey] ? -1 : a[columnKey] > b[columnKey] ? 1 : 0) * (direction === 'asc' ? 1 : -1));
  }
  return out;
}

export const orderSource: ServerSideDataSource<Order> = {
  getRows: async ({ startIndex, endIndex, query, signal }) => {
    server.calls.push(`get ${startIndex}-${endIndex} ${JSON.stringify(query)}`);
    await wait(latency(), signal);
    if (server.failNextRead || Math.random() < server.failRate) { server.failNextRead = false; throw new Error('503 Service Unavailable'); }
    const all = applyQuery(db, query);
    return { rows: all.slice(startIndex, endIndex).map((r) => ({ ...r })), totalRowCount: all.length };
  },
  updateRows: async ({ updates }) => {
    server.calls.push(`write ${updates.length}`);
    server.writes.push(updates.map((u) => ({ key: u.rowKey, changes: u.changes })));
    await wait(latency());
    if (server.failNextWrite || Math.random() < server.failRate) { server.failNextWrite = false; throw new Error('保存できませんでした'); }
    for (const u of updates) { const i = db.findIndex((r) => r.id === u.rowKey); if (i >= 0) db[i] = { ...db[i]!, ...u.row }; }
  },
};

const KINDS = ['本体', '付属品', '消耗品', '作業'];
export const makeLines = (orderId: string): Line[] => {
  const n = Number(orderId.slice(1));
  const count = 20 + (n % 31);
  return Array.from({ length: count }, (_, i) => ({
    id: `${orderId}-${i + 1}`, kind: KINDS[Math.min(3, Math.floor(i / 6))]!, code: `P-${1000 + ((n + i * 17) % 900)}`,
    name: `部材 ${String.fromCharCode(65 + (i % 26))}${i + 1}`, qty: 1 + ((n + i) % 12), allocated: Math.min((n + i) % 5, 1 + ((n + i) % 12)), price: 100 * (1 + ((n + i * 3) % 90)), memo: i % 5 === 0 ? '要確認' : '',
  }));
};
