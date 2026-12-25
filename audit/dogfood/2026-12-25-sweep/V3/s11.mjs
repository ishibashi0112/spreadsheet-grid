import { scenes } from './scn.mjs';
// IME の変換中の割り込み
const vals = (h, c) => h.ev((c) => window.__v3.rows().map((r) => `${r.id}:${r[c]}`).join(' '), c);
const e = (n) => (h) => h.op({ op: 'ext', name: n, a: 0, b: 0 });
const insTop = (h) => h.ev(() => { const v = window.__v3; v.host.setRows([{ ...v.rows()[0], id: 99, name: '新着' }, ...v.rows()]); });
const del = (id) => (h) => h.ev((id) => { const v = window.__v3; v.host.setRows(v.rows().filter((r) => r.id !== id)); }, id);
const list = [];
const INTS = [['変化なし', async () => {}], ['上に 1 行', insTop], ['その行を消す', del(3)], ['逆順', e('reverse')], ['列を逆順', e('colReverse')], ['readOnly', e('readOnly')], ['loading', e('loading')], ['undo()', (h) => h.ev(() => window.__v3.grid().undo())], ['同じ行の値が外で変わる', (h) => h.ev(() => { const v = window.__v3; v.host.setRows(v.rows().map((r) => r.id === 3 ? { ...r, name: '外' } : r)); })], ['並べ替え', (h) => h.ev(() => window.__v3.grid().applyState({ sort: [{ columnKey: 'price', direction: 'desc' }] }))], ['selectCell(5 行目)', (h) => h.ev(() => window.__v3.grid().selectCell(4, 1))]];
for (const mode of ['エディタ', '直接入力']) for (const editRow of mode === 'エディタ' ? [false, true] : [false]) for (const [n, f] of INTS) list.push([`IME 変換中(${mode}${editRow ? '・行' : ''}): ${n} → 確定 → Enter`, { rows: 6, ime: mode === '直接入力', editRow }, async (h) => {
  const cdp = await h.page.context().newCDPSession(h.page);
  await h.click(5, 'note'); await h.k.press('Delete'); await h.wait(60);
  if (mode === 'エディタ') { await h.dbl(3, 'name'); await h.k.press('Control+a'); } else await h.click(3, 'name'); await h.wait(80);
  await cdp.send('Input.imeSetComposition', { text: 'かんじ', selectionStart: 3, selectionEnd: 3 }); await h.wait(60);
  await f(h); await h.wait(100);
  await cdp.send('Input.imeSetComposition', { text: '漢字', selectionStart: 2, selectionEnd: 2 }).catch(() => {}); await h.wait(30);
  await cdp.send('Input.insertText', { text: '漢字' }).catch(() => {}); await h.wait(80);
  const mid = await h.snap(); await h.k.press('Enter'); if (editRow) await h.ev(() => window.__v3.grid().stopRowEdit()); await h.wait(100);
  return `途中 ${JSON.stringify(mid)}\n   ${await vals(h, 'name')} | ${JSON.stringify(await h.snap())}`;
}]);
await scenes(list);