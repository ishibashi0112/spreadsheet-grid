export const cfg = JSON.parse(new URLSearchParams(location.search).get('cfg') ?? '{}');
export type Row = { id: number; name: string; qty: number; price: number; note: string; kind: string };
const mk = (i: number): Row => ({ id: i, name: `名前${i}`, qty: (i * 7) % 50, price: 1000 - i * 3, note: `メモ${i}`, kind: ['A', 'B', 'C'][i % 3] });
const N = cfg.rows ?? 60;
const w = window as any;
const db: Row[] = Array.from({ length: N }, (_, i) => mk(i + 1));
const errors: string[] = (w.__errors = []);
const ce = console.error; console.error = (...a: any[]) => { errors.push(a.map((x) => x?.message ?? String(x)).join(' ').slice(0, 300)); ce(...a); };
window.addEventListener('error', (e) => errors.push('uncaught ' + e.message)); window.addEventListener('unhandledrejection', (e) => errors.push('unhandled ' + (e.reason?.message ?? e.reason)));
// 保留: hold=true の間、応答は手で返す
export const S: any = (w.__s = { db, hold: { get: false, put: false }, pend: [] as any[], log: [] as any[], delay: cfg.delay ?? 0, fail: 0, events: [] as any[] });
const wait = (kind: string, info: any) => new Promise<boolean>((res) => {
  const go = (ok: boolean) => res(ok);
  if (S.hold[kind]) S.pend.push({ kind, info, go }); else setTimeout(() => go(!(kind === 'put' && S.fail > 0 && S.fail-- > 0)), typeof S.delay === 'function' ? S.delay() : S.delay);
});
S.release = (kind?: string, ok = true, idx = -1) => { const l = S.pend.filter((p: any) => !kind || p.kind === kind); const t = idx >= 0 ? [l[idx]].filter(Boolean) : l; for (const p of t) { S.pend.splice(S.pend.indexOf(p), 1); p.go(ok); } return t.length; };
let seed = cfg.seed ?? 1; S.rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const query = (q: any) => {
  let r = db.slice();
  if (q.globalText) r = r.filter((x) => Object.values(x).some((v) => String(v).includes(q.globalText)));
  for (const [k, f] of Object.entries<any>(q.columnFilters ?? {})) { if (f.kind === 'text') r = r.filter((x: any) => String(x[k]).includes(f.value)); if (f.kind === 'number' && f.parsed?.mode === 'comparison') r = r.filter((x: any) => (f.parsed.operator === '>=' ? x[k] >= f.parsed.value : x[k] < f.parsed.value)); }
  for (const s of q.sort ?? []) r = r.slice().sort((a: any, b: any) => ((a[s.columnKey] < b[s.columnKey] ? -1 : a[s.columnKey] > b[s.columnKey] ? 1 : a.id - b.id)) * (s.direction === 'asc' ? 1 : -1));
  return r;
};
S.query = query;
export const makeSource = () => ({
  blockSize: cfg.block ?? 20, ...(cfg.maxBlocks ? { maxCachedBlocks: cfg.maxBlocks } : {}),
  getRows: async ({ startIndex, endIndex, query: q, signal }: any) => {
    S.log.push(`get ${startIndex}-${endIndex} ${JSON.stringify(q)}`);
    if (cfg.realistic) { const r = query(q).slice(startIndex, endIndex).map((x) => ({ ...x })); const n = query(q).length; await new Promise((r) => setTimeout(r, S.rnd() * (cfg.jitter ?? 150))); if (signal.aborted) throw new DOMException('abort', 'AbortError'); if (S.rnd() < (cfg.getFail ?? 0)) throw new Error('取得失敗'); return { rows: r, totalRowCount: n }; }
    const snap = cfg.readAtRequest ? query(q) : null; // 応答の中身を頼んだときの値にする
    await wait('get', { startIndex }); if (signal.aborted) throw new DOMException('abort', 'AbortError');
    const r = snap ?? query(q); return { rows: r.slice(startIndex, endIndex).map((x) => ({ ...x })), totalRowCount: r.length };
  },
  ...(cfg.noWrite ? {} : { updateRows: async ({ updates }: any) => {
    const d = updates.map((u: any) => `${u.rowKey}@${u.rowIndex}:${u.changes.map((c: any) => `${c.columnKey}=${JSON.stringify(c.previousValue)}→${JSON.stringify(c.newValue)}`).join(',')}`).join(' ');
    S.log.push(`put ${d}`);
    if (cfg.realistic) { const ng = S.rnd() < (cfg.failRate ?? 0); if (!ng) apply(updates); S.log.push(`  sv ${ng ? 'NG' : 'ok'}`); const res = cfg.echo ? updates.map((u: any) => ({ ...db.find((r) => r.id === u.rowKey)! })) : null; await new Promise((r) => setTimeout(r, S.rnd() * (cfg.jitter ?? 150))); if (ng) throw new Error('保存失敗'); return res ? { rows: res } : undefined; }
    if (cfg.commitEarly) apply(updates);
    const ok = await wait('put', { d }); S.log.push(`put ${ok ? 'ok' : 'NG'} ${d}`);
    if (!ok) throw new Error('保存失敗');
    if (!cfg.commitEarly) apply(updates);
    if (cfg.echo) return { rows: updates.map((u: any) => ({ ...db.find((r) => r.id === u.rowKey)! })) };
    return undefined;
  } }),
});
const apply = (updates: any[]) => { for (const u of updates) { const r: any = db.find((x) => x.id === u.rowKey); if (r) for (const c of u.changes) r[c.columnKey] = c.newValue; } };
export const cols = (): any[] => [
    { key: 'name', title: '名前', width: 140, editable: true, filterType: 'text' }, { key: 'qty', title: '数量', width: 90, editable: true, editor: { type: 'number' }, filterType: 'number' },
    { key: 'price', title: '単価', width: 90, editable: true, editor: { type: 'number' } }, { key: 'note', title: 'メモ', width: 140, editable: true },
    { key: 'kind', title: '区分', width: 90, editable: true, editor: { type: 'select', options: ['A', 'B', 'C'].map((v) => ({ value: v, label: v })) } },
  ];
export const baseProps: any = { rowKeyGetter: (r: Row) => r.id, height: 420, showRowNumber: true, enableRowSelection: true, fillHandle: true, find: true, enableContextMenu: 'standard', motion: 'off',
    ...(cfg.keep ? { serverSideRefetch: 'keep' } : {}), ...(cfg.editRow ? { editMode: 'row' } : {}), ...(cfg.pagination ? { pagination: cfg.pagination } : {}), ...(cfg.ime ? { imeDirectInput: true } : {}), ...(cfg.detail ? { detailRow: { render: (r: any) => String(r.row?.name ?? r.name), height: 60 } } : {}), ...(cfg.props ?? {}),
    onServerSideWriteError: (e: any, x: any) => S.events.push(`writeError ${x.updates.map((u: any) => `${u.rowKey}:${u.changes.map((c: any) => c.columnKey).join(',')}`).join(' ')}`), onServerSideLoadError: (e: any) => S.events.push(`loadError ${e.message}`) };
S.view = () => [...document.querySelectorAll<HTMLElement>('.ssg-body-row[data-row-key]')].reduce((m: any, r) => { const k = r.dataset.rowKey!; m[k] ??= { top: r.getBoundingClientRect().top }; for (const c of r.querySelectorAll<HTMLElement>('.ssg-body-cell[data-ssg-col-key]')) if (!c.dataset.ssgColKey!.startsWith('__')) m[k][c.dataset.ssgColKey!] = c.getAttribute('aria-owns') ? '<編集>' : c.textContent; return m; }, {});
S.snap = () => { const e = document.querySelector<HTMLElement>('.ssg-body-cell[aria-owns]'); const a = document.querySelector<HTMLElement>('.ssg-body-cell[data-ssg-active], .ssg-body-cell[aria-selected="true"]'); const g = S.grid(); return { edit: e ? `${e.closest<HTMLElement>('.ssg-body-row')!.dataset.rowKey}/${e.dataset.ssgColKey}=${JSON.stringify((document.querySelector('.ssg-cell-editor') as any)?.value ?? null)}` : null, act: a ? `${a.closest<HTMLElement>('.ssg-body-row')?.dataset.rowKey}/${a.dataset.ssgColKey}` : null, skel: document.querySelectorAll('.ssg-body-row--skeleton, .ssg-skeleton, [class*="skeleton"]').length, refetching: !!document.querySelector('.ssg-root--refetching'), notice: document.querySelector('[class*="notice"]')?.textContent ?? null, bar: [...document.querySelectorAll('[role="alert"], [class*="error-bar"]')].map((x) => x.textContent).join('|') || null, focus: (document.activeElement as any)?.className?.toString().slice(0, 40), n: g?.getRowCounts?.() }; };