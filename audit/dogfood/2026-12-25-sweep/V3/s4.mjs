import { scenes } from './scn.mjs';
const g = (h, f, a) => h.ev(f, a);
const names = (h, c = 'name') => h.ev((c) => window.__v3.rows().map((r) => `${r.id}:${r[c] && typeof r[c] === 'object' ? r[c].name : r[c]}`).join(' '), c);
const insTop = (h) => h.ev(() => { const v = window.__v3; v.host.setRows([{ ...v.rows()[0], id: 99, name: '新着', qty: 1000 }, ...v.rows()]); });
const del = (h, id) => h.ev((id) => { const v = window.__v3; v.host.setRows(v.rows().filter((r) => r.id !== id)); }, id);
const list = [];
// A 履歴と readOnly / loading
for (const [n, prop] of [['readOnly', 'readOnly'], ['loading', 'loading'], ['なし', null]]) for (const [m, opt] of [['undoable:false', { undoable: false }], ['asSaved', { asSaved: true }], ['ふつう', undefined]]) list.push([`履歴: 直す → ${n} → applyRows(${m}) → 戻す`, { rows: 5, tc: true }, async (h) => {
  await h.click(2, 'name'); await h.k.type('N2'); await h.k.press('Enter'); await h.wait(80);
  const c0 = await g(h, () => window.__v3.grid().canUndo());
  if (prop) await h.ev((p) => window.__v3.host.setProps({ [p]: true }), prop); await h.wait(50);
  await h.ev((opt) => window.__v3.grid().applyRows((p) => p.map((r) => (r.id === 4 ? { ...r, qty: 777 } : r)), opt), opt); await h.wait(50);
  if (prop) await h.ev((p) => window.__v3.host.setProps({ [p]: false }), prop); await h.wait(50);
  const c1 = await g(h, () => window.__v3.grid().canUndo()); await h.ev(() => window.__v3.grid().undo()); await h.wait(50);
  return `canUndo ${c0} → ${c1} | 戻した後 ${await names(h)} | qty4 ${(await h.row(4)).qty}`;
}]);
// B 切り取り → 変わる → 貼る
for (const [n, f] of [['変化なし', async () => {}], ['上に 1 行', insTop], ['元の 3 を消す', (h) => del(h, 3)], ['逆順', (h) => h.op({ op: 'ext', name: 'reverse', a: 0, b: 0 })], ['列を逆順', (h) => h.op({ op: 'ext', name: 'colReverse', a: 0, b: 0 })], ['元の 3 の値が外で変わる', (h) => h.ev(() => { const v = window.__v3; v.host.setRows(v.rows().map((r) => r.id === 3 ? { ...r, name: '外' } : r)); })], ['並べ替え', (h) => h.ev(() => window.__v3.grid().applyState({ sort: [{ columnKey: 'price', direction: 'desc' }] }))], ['絞り込みで 3 が外れる', (h) => h.ev(() => window.__v3.grid().applyState({ filters: { globalText: '', columnFilters: { cat: { kind: 'set', mode: 'include', values: ['A', 'C'] } } } }))]])
  for (const key of ['Control+x', 'Control+c']) list.push([`${key} → ${n} → 貼る`, { rows: 8 }, async (h) => {
    await h.click(3, 'name'); await h.k.press('Shift+ArrowDown'); await h.wait(50); await h.k.press(key); await h.wait(80); await f(h); await h.wait(80);
    const ov = await h.ev(() => { const o = document.querySelector('.ssg-copy-range-overlay, [class*="copy-range"]'); if (!o) return null; const b = o.getBoundingClientRect(); const e = document.elementsFromPoint(b.left + 8, b.top + 8).map((x) => x.closest('.ssg-body-row')?.dataset.rowKey).find(Boolean); return `${e}〜 高さ ${Math.round(b.height)}`; });
    await h.click(7, 'note'); await h.k.press('Control+v'); await h.wait(150);
    return `点線 ${ov}\n   name ${await names(h)}\n   note ${(await names(h, 'note')).replace(/長いメモ \d です。[^ ]*/g, '長')}`;
  }]);
await scenes(list);