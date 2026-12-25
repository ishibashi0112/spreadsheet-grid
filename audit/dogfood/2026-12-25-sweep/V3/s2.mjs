import { scenes } from './scn.mjs';
const names = (h) => h.ev(() => window.__v3.rows().map((r) => `${r.id}:${r.name}`).join(' '));
const list = [];
for (const editRow of [false, true]) for (const [n, cfg, f] of [
  ['その行がほかの人に消された', {}, (h) => h.ev(() => { const v = window.__v3; v.host.setRows(v.rows().filter((r) => r.id !== 3)); })],
  ['絞り込み中、外からの更新でその行が条件から外れた', { filt: 1 }, (h) => h.ev(() => { const v = window.__v3; v.host.setRows(v.rows().map((r) => r.id === 3 ? { ...r, cat: 'D' } : r)); })],
  ['ページ送り、上に新しい行が届いてその行が次のページへ', { pagination: 5, rows: 12, key: 5 }, (h) => h.ev(() => { const v = window.__v3; v.host.setRows([{ ...v.rows()[0], id: 99, name: '新着' }, ...v.rows()]); })],
]) list.push([`打っている途中(${editRow ? '行' : 'セル'}): ${n}`, { rows: 6, editRow, ...cfg }, async (h) => {
  if (cfg.filt) await h.ev(() => window.__v3.grid().applyState({ filters: { globalText: '', columnFilters: { cat: { kind: 'set', mode: 'include', values: ['A', 'B', 'C'] } } } }));
  const key = cfg.key ?? 3; await h.wait(); const before = await names(h);
  await h.dbl(key, 'name'); await h.k.press('Control+a'); await h.k.type('abc'); await f(h); await h.wait(50); await h.k.type('def'); await h.k.press('Enter'); if (editRow) await h.ev(() => window.__v3.grid().stopRowEdit()); await h.wait(100);
  return `${before}\n   → ${await names(h)}`;
}]);
await scenes(list);