import { scenes } from './scn.mjs';
const ext = (h, n, a = 0, b = 0) => h.ev(([n, a, b]) => window.__v3.external(n, a, b), [n, a, b]);
const wr = async (h) => (await h.evs()).filter((e) => e.type === 'rows').map((e) => JSON.stringify({ c: e.cells, a: e.added, r: e.removed })).join(' ');
const col = (h, c) => h.ev((c) => window.__v3.rows().map((r) => `${r.id}:${r[c]}`).join(' '), c);
const insTop = (h) => h.ev(() => { const v = window.__v3; v.host.setRows([{ ...v.rows()[0], id: 99, name: '新着', qty: 1000 }, ...v.rows()]); });
const drag = async (h, from, to, mid) => { await h.m.move(from.x, from.y); await h.m.down(); await h.m.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 3 }); await h.wait(50); await mid(h); await h.wait(80); await h.m.move(to.x, to.y, { steps: 3 }); await h.wait(50); await h.m.up(); await h.wait(100); };
const list = [];
for (const [n, f] of [['上に 1 行', insTop], ['3 を消す', (h) => h.ev(() => { const v = window.__v3; v.host.setRows(v.rows().filter((r) => r.id !== 3)); })], ['逆順', (h) => ext(h, 'reverse')], ['列を逆順', (h) => ext(h, 'colReverse')], ['readOnly', (h) => ext(h, 'readOnly')], ['loading', (h) => ext(h, 'loading')], ['blur', (h) => ext(h, 'blur')], ['並べ替え', (h) => h.ev(() => window.__v3.grid().applyState({ sort: [{ columnKey: 'price', direction: 'desc' }] }))], ['undo()', (h) => h.ev(() => window.__v3.grid().undo())], ['表を外す', (h) => h.ev(() => { window.__v3.host.mount(false); setTimeout(() => window.__v3.host.mount(true), 30); })]]) {
  list.push([`フィルのドラッグ中: ${n}`, { rows: 8, fill: true }, async (h) => {
    await h.click(6, 'cat'); await h.click(1, 'name'); await h.k.type('N1'); await h.k.press('Enter'); await h.wait(80); await h.click(3, 'qty'); await h.k.press('Shift+ArrowDown'); await h.wait(80); await h.evs(); const b = await col(h, 'qty');
    const p = await h.ev(() => window.__v3.pickEl('.ssg-fill-handle', 0)); const t = await h.cell(6, 'qty'); await drag(h, p, t, f);
    return `${b}\n   → ${await col(h, 'qty')} | ${await wr(h)} | ${JSON.stringify(await h.snap())}`;
  }]);
  for (const rd of ['ghost', 'live']) list.push([`行のドラッグ中(${rd}): ${n}`, { rows: 8, rowDrag: rd }, async (h) => {
    await h.click(1, 'name'); await h.k.type('N1'); await h.k.press('Enter'); await h.wait(80); await h.evs(); const b = await h.rows();
    const p = await h.cell(2, '__ssg_row_drag_handle__'); const t = await h.cell(6, '__ssg_row_drag_handle__'); await drag(h, p, { x: t.x, y: t.y + 10 }, f);
    return `${b} → ${await h.rows()} | ${await wr(h)} | 残骸 ${await h.ev(() => document.querySelectorAll('[class*="drag-ghost"], [class*="drop-line"], [class*="drag-line"], .ssg-body-row--dragging').length)}`;
  }]);
}
await scenes(list);