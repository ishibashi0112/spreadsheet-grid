import { scenes } from './scn.mjs';
const ext = (h, n, a = 0, b = 0) => h.ev(([n, a, b]) => window.__v3.external(n, a, b), [n, a, b]);
const changed = async (h) => (await h.evs()).filter((e) => e.type === 'rows').map((e) => JSON.stringify({ c: e.cells, a: e.added, r: e.removed })).join(' ');
const list = [];
for (const editRow of [false, true]) for (const [n, f] of [
  ['上に 1 行', (h) => ext(h, 'insTop')], ['逆順', (h) => ext(h, 'reverse')], ['その行を消す', (h) => h.ev(() => { const v = window.__v3; v.host.setRows(v.rows().filter((r) => r.id !== 3)); })],
  ['name の列を外す', (h) => h.ev(() => { const v = window.__v3; v.host.setColumns(v.host.getColumns().filter((c) => c.key !== 'name')); })], ['列を逆順', (h) => ext(h, 'colReverse')], ['readOnly', (h) => ext(h, 'readOnly')], ['loading', (h) => ext(h, 'loading')],
  ['並べ替え', (h) => h.ev(() => window.__v3.grid().applyState({ sort: [{ columnKey: 'qty', direction: 'desc' }] }))], ['その行が絞り込みで外れる', (h) => h.ev(() => window.__v3.grid().applyState({ filters: { globalText: '名前5', columnFilters: {} } }))],
  ['空に', (h) => ext(h, 'empty')], ['undo()', (h) => h.ev(() => window.__v3.grid().undo())], ['applyRows でその行の name を変える', (h) => h.ev(() => window.__v3.grid().applyRows((p) => p.map((r) => r.id === 3 ? { ...r, name: 'server', qty: 99 } : r)))],
  ['deleteRows([3])', (h) => h.ev(() => window.__v3.grid().deleteRows([3]))], ['insertRows before 1', (h) => h.ev(() => window.__v3.grid().insertRows({ before: 1 }))], ['moveRow(3,0)', (h) => h.ev(() => window.__v3.grid().moveRow(3, 0))], ['setPageSize', (h) => h.ev(() => window.__v3.host.setProps({ pagination: { pageSize: 2 } }))],
]) list.push([`編集中(${editRow ? '行' : 'セル'}): ${n}`, { rows: 6, editRow }, async (h) => {
  await h.click(5, 'cat'); await h.click(1, 'qty'); await h.k.type('55'); await h.k.press('Enter'); if (editRow) { await h.wait(); } await h.wait(); await h.evs();
  await h.dbl(3, 'name'); await h.k.press('Control+a'); await h.k.type('abc'); const s0 = await h.snap(); await f(h); await h.wait(150); const s1 = await h.snap(); const mid = await changed(h); await h.k.press('Enter'); await h.wait(150); const after = await changed(h);
  return `前 ${s0.edit} 途中 ${s1.edit} (${mid}) → Enter 後の書き込み ${after} | 3=${(await h.row(3))?.name} | ${JSON.stringify(await h.snap())}`;
}]);
await scenes(list);