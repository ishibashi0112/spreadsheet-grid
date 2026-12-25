import { scenes } from './scn.mjs';
const vals = (h, c) => h.ev((c) => window.__v3.rows().map((r) => `${r.id}:${Array.isArray(r[c]) ? r[c].join('+') : r[c]}`).join(' '), c);
const insTop = (h) => h.ev(() => { const v = window.__v3; v.host.setRows([{ ...v.rows()[0], id: 99, name: '新着', qty: 1000 }, ...v.rows()]); });
const del = (id) => (h) => h.ev((id) => { const v = window.__v3; v.host.setRows(v.rows().filter((r) => r.id !== id)); }, id);
const colRm = (c) => (h) => h.ev((c) => { const v = window.__v3; v.host.setColumns(v.host.getColumns().filter((x) => x.key !== c)); }, c);
const colRev = (h) => h.op({ op: 'ext', name: 'colReverse', a: 0, b: 0 });
const list = [];
const ints = (c) => [['上に 1 行', insTop], ['その行を消す', del(3)], ['逆順', (h) => h.op({ op: 'ext', name: 'reverse', a: 0, b: 0 })], ['列を逆順', colRev], ['その列を消す', colRm(c)], ['readOnly', (h) => h.op({ op: 'ext', name: 'readOnly', a: 0, b: 0 })], ['空', (h) => h.op({ op: 'ext', name: 'empty', a: 0, b: 0 })]];
const show = async (h, c) => `${await vals(h, c)} | ${JSON.stringify(await h.snap())} | 残り ${await h.ev(() => document.querySelectorAll('[role="listbox"], .ssg-calendar, [class*="calendar"][role], .ssg-cell-editor').length)}`;
for (const [n, f] of ints('cat')) {
  list.push([`select の一覧を開いたまま: ${n} → 一覧の「D」を押す`, { rows: 6 }, async (h) => {
    await h.dbl(3, 'cat'); await h.wait(100); const b = await vals(h, 'cat'); await f(h); await h.wait(100);
    const p = await h.ev(() => { const o = [...document.querySelectorAll('[role="option"]')].find((x) => x.textContent.trim() === 'D'); if (!o) return null; const b = o.getBoundingClientRect(); return { x: b.left + 10, y: b.top + 8 }; });
    if (p) await h.m.click(p.x, p.y); await h.wait(100); return `${b} → ${p ? '' : '(一覧なし) '}${await show(h, 'cat')}`;
  }]);
  list.push([`検索つき select で打つ途中: ${n} → 続けて打って Enter`, { rows: 6, selectSearch: true }, async (h) => {
    await h.click(3, 'cat'); await h.k.type('D'); await h.wait(100); const b = await vals(h, 'cat'); await f(h); await h.wait(100); await h.k.press('Enter'); await h.wait(100); return `${b} → ${await show(h, 'cat')}`;
  }]);
}
for (const [n, f] of ints('tags')) list.push([`複数選択を開いたまま: ${n} → 「白」を足して Enter`, { rows: 6 }, async (h) => {
  await h.dbl(3, 'tags'); await h.wait(100); const b = await vals(h, 'tags'); await f(h); await h.wait(100);
  const p = await h.ev(() => { const o = [...document.querySelectorAll('[role="option"]')].find((x) => x.textContent.trim() === '白'); if (!o) return null; const b = o.getBoundingClientRect(); return { x: b.left + 10, y: b.top + 8 }; });
  if (p) await h.m.click(p.x, p.y); await h.wait(60); await h.k.press('Enter'); await h.wait(100); return `${b} → ${p ? '' : '(一覧なし) '}${await show(h, 'tags')}`;
}]);
for (const [n, f] of ints('date')) list.push([`カレンダーを開いたまま: ${n} → 20 日を押す`, { rows: 6 }, async (h) => {
  await h.dbl(3, 'date'); await h.wait(300); const b = await vals(h, 'date'); await f(h); await h.wait(100);
  const p = await h.ev(() => { const o = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === '20' && x.getBoundingClientRect().width > 0); if (!o) return null; const b = o.getBoundingClientRect(); return { x: b.left + 10, y: b.top + 8 }; });
  if (p) await h.m.click(p.x, p.y); await h.wait(100); return `${b} → ${p ? '' : '(カレンダーなし) '}${await show(h, 'date')}`;
}]);
for (const [n, f] of [['その列を消す', colRm('name')], ['その列を隠す', (h) => h.ev(() => { const v = window.__v3; v.host.setColumns(v.host.getColumns().map((c) => c.key === 'name' ? { ...c, visible: false } : c)); })], ['列を逆順', colRev], ['readOnly→戻す', async (h) => { await h.ev(() => window.__v3.host.setProps({ readOnly: true })); await h.wait(40); await h.ev(() => window.__v3.host.setProps({ readOnly: false })); }], ['remount', (h) => h.op({ op: 'ext', name: 'remount', a: 0, b: 0 })], ['空 → 戻る', async (h) => { const keep = await h.ev(() => { window.__keep = window.__v3.rows(); window.__v3.host.setRows([]); }); void keep; await h.wait(60); await h.ev(() => window.__v3.host.setRows(window.__keep)); }]])
  for (const editRow of [false, true]) list.push([`打つ途中(${editRow ? '行' : 'セル'}): ${n} → 続けて打つ`, { rows: 6, editRow }, async (h) => {
    await h.dbl(3, 'name'); await h.k.press('Control+a'); await h.k.type('12'); await f(h); await h.wait(100); await h.k.type('34'); await h.k.press('Enter'); if (editRow) await h.ev(() => window.__v3.grid()?.stopRowEdit()); await h.wait(100);
    return `name ${await vals(h, 'name')}\n   qty ${await vals(h, 'qty')}\n   calc列など ${JSON.stringify((await h.evs()).filter((e) => e.type === 'rows').map((e) => e.cells))} ${JSON.stringify(await h.snap())}`;
  }]);
await scenes(list);