import { sscenes } from './ssrm.mjs';
const L = []; const g = (h, f, a) => h.ev(([f, a]) => window.__s.grid()[f](...a), [f, a ?? []]);
const ghosts = (h) => h.ev(() => { const o = {}; for (const r of document.querySelectorAll('.ssg-body-row')) { const k = (r.dataset.pane ?? '') + '#' + r.getAttribute('aria-rowindex'); (o[k] ??= []).push(r.dataset.rowKey ?? '-'); } const keys = {}; for (const r of document.querySelectorAll('.ssg-body-row[data-row-key]')) { const k = (r.dataset.pane ?? '') + '#' + r.dataset.rowKey; (keys[k] ??= []).push(r.getAttribute('aria-rowindex')); } return { 行数: document.querySelectorAll('.ssg-body-row').length, 同じ位置に2つ: Object.entries(o).filter((x) => x[1].length > 1).slice(0, 6).map((x) => x[0] + '=' + x[1]).join(' '), 同じキー: Object.entries(keys).filter((x) => x[1].length > 1).slice(0, 6).map((x) => x[0] + '=' + x[1]).join(' ') }; });
for (const keep of [false, true]) for (const detail of [false, true]) L.push([`ブロックをまたぐ重なり${keep ? ' keep' : ''}${detail ? ' 展開行' : ''}: 並べ替えた列を直して次のブロックを読む`, { keep, detail, rows: 60, block: 5 }, async (h) => {
  await h.ev(() => window.__s.grid().applyState({ sort: [{ columnKey: 'price', direction: 'asc' }] })); await h.wait(700); await h.hold(true, false);
  const first = await h.ev(() => Object.entries(window.__s.view()).sort((a, b) => a[1].top - b[1].top).slice(0, 5).map((x) => x[0])); await h.log();
  const o = [first.join(',')];
  // 2 行目の値を大きくして 12 番目へ動かす(サーバーの並び)。12 番目のブロックを読み直す = 読み込んだブロックだけ捨てる手が無いので、遠くへ行って戻る代わりに小さいキャッシュで
  await h.hold(false, false);
  await h.click(first[1], 'price'); const v = await h.ev(() => window.__s.query({ sort: [{ columnKey: 'price', direction: 'asc' }] })[24].price + 1); await h.k.type(String(v)); await h.k.press('Enter'); await h.wait(300);
  for (const p of [22, 10, 0, 22, 59, 0]) { await h.ev((p) => window.__s.grid().scrollToRow(p), p); await h.wait(250); o.push(`${p}:${JSON.stringify(await ghosts(h))}`); }
  await h.ev(() => window.__s.grid().applyState({ sort: [] })); await h.wait(800); o.push(`並べ替えを外す:${JSON.stringify(await ghosts(h))}`); return o.join('\n   ');
}]);
await sscenes(L);