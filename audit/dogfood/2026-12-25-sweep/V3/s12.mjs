import { sscenes } from './ssrm.mjs';
const refresh = (h) => h.ev(() => window.__s.grid().refreshServerSide());
const sort = (k, d) => (h) => h.ev(([k, d]) => window.__s.grid().applyState({ sort: [{ columnKey: k, direction: d }] }), [k, d]);
const L = [];
// 1. 打っている途中の取り直し・絞り込み・並べ替え・行の増減
const INT = [['取り直し(すぐ届く)', async (h) => { await refresh(h); }], ['取り直し + 上に 1 行', async (h) => { await h.ev(() => window.__s.db.unshift({ id: 99, name: '新着', qty: 1, price: 2000, note: '', kind: 'A' })); await refresh(h); }], ['取り直し + その行が消えた', async (h) => { await h.ev(() => window.__s.db.splice(2, 1)); await refresh(h); }], ['並べ替え', sort('price', 'asc')], ['dataSource を作り直し', (h) => h.ev(() => window.__s.newSource())], ['refreshToken', (h) => h.ev(() => window.__s.setProps({ serverSideRefreshToken: 5 }))], ['readOnly', (h) => h.ev(() => window.__s.setProps({ readOnly: true }))]];
for (const keep of [false, true]) for (const editRow of [false, true]) for (const slow of [false, true]) for (const [n, f] of INT) L.push([`途中${keep ? ' keep' : ''}${editRow ? ' 行' : ''}${slow ? ' 遅い' : ''}: abc → ${n} → def → Enter`, { keep, editRow }, async (h) => {
  await h.click(3, 'name'); if (slow) await h.hold(true, false); await h.k.type('abc'); await h.wait(40); await f(h); await h.wait(slow ? 60 : 200); const mid = await h.snap(); await h.k.type('def'); await h.wait(30); const mid2 = await h.snap(); if (slow) { await h.hold(false, false); await h.rel(); await h.wait(150); } const m3 = await h.snap(); await h.k.press('Enter'); if (editRow) await h.ev(() => window.__s.grid().stopRowEdit()); await h.wait(150);
  return `途中 ${mid.edit} 知らせ=${mid.notice} skel=${mid.skel} focus=${mid.focus} | 続き ${mid2.edit} | 届いた後 ${m3.edit}\n   DB ${await h.db(2, 3, 4)} | ${(await h.log()).filter((x) => x.startsWith('put') && !x.startsWith('put ok')).join(' ; ')} | ${JSON.stringify((await h.snap()).act)}`;
}]);
await sscenes(L);