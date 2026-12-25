import { scenes } from './scn.mjs';
const vals = (h, c) => h.ev((c) => window.__v3.rows().map((r) => `${r.id}:${Array.isArray(r[c]) ? r[c].join('+') : r[c]}`).join(' ').replace(/長いメモ (\d+) です。[^ ]*/g, '長$1'), c);
const wr = async (h) => (await h.evs()).filter((e) => e.type === 'rows').map((e) => JSON.stringify([e.cells, e.added, e.removed])).join(' ');
const undoAll = (h) => h.ev(async () => { const g = window.__v3.grid(); const b = window.__v3.rowsJson(); let i = 0; while (g.canUndo() && i < 30) { g.undo(); await new Promise((r) => setTimeout(r, 40)); i += 1; } const u = window.__v3.rowsJson(); for (let k = 0; k < i; k += 1) { g.redo(); await new Promise((r) => setTimeout(r, 40)); } return `戻す×${i} やり直す×${i} ${window.__v3.rowsJson() === b ? '同じ' : '違う!!'} 先頭 ${JSON.parse(u).length} 行`; });
const pick = (h, s) => h.ev((s) => window.__v3.pickEl(s, 0), s);
const sel = (h, r0, c0, r1, c1) => h.ev(([r0, c0, r1, c1]) => { const g = window.__v3.grid(); g.selectRange({ start: { row: r0, col: g.getColIndex(c0) }, end: { row: r1, col: g.getColIndex(c1) } }); g.focus(); }, [r0, c0, r1, c1]);
const list = []; const S = (n, cfg, fn) => list.push([n, cfg, fn]);
// 差分の表示: baseline = 最初の行。行 3・4 を消し、2 を直した表
const diffCfg = { rows: 8, tc: 'base', tcOpts: { showRemoved: true }, fill: true, newRow: true, find: true, rowSel: true };
const prep = async (h) => { await h.ev(() => window.__v3.grid().deleteRows([3, 4])); await h.wait(80); await h.evs(); };
for (const op of ['Delete', 'paste', 'fill', 'Control+c→貼る', 'Control+d', 'Control+Enter', '行の全選択', 'すべて置換', 'エクスポート', '行を挿入(ハンドル)', '並べ替え']) S(`差分(消した行 3・4 を見せる)をまたぐ範囲に ${op}`, diffCfg, async (h) => {
  await prep(h); await sel(h, 1, 'qty', 4, 'qty'); await h.wait(80); const s = await h.snap(); let extra = '';
  if (op === 'Delete' || op === 'Control+d') await h.k.press(op); else if (op === 'paste') await h.paste('1\n2\n3\n4');
  else if (op === 'fill') { await sel(h, 1, 'qty', 1, 'qty'); await h.wait(80); const p = await pick(h, '.ssg-fill-handle'); await h.m.move(p.x, p.y); await h.m.down(); await h.m.move(p.x, p.y + 30); await h.m.move(p.x, p.y + 170, { steps: 4 }); await h.wait(60); await h.m.up(); }
  else if (op === 'Control+c→貼る') { await h.k.press('Control+c'); await h.wait(60); extra = JSON.stringify(await h.ev(() => navigator.clipboard.readText())); await h.click(6, 'note'); await h.k.press('Control+v'); }
  else if (op === 'Control+Enter') { await h.k.type('9'); await h.k.press('Control+Enter'); }
  else if (op === '行の全選択') { await h.ev(() => window.__v3.grid().selectAllRows()); await h.wait(60); extra = JSON.stringify(await h.ev(() => window.__v3.grid().getSelectedRows?.().map((r) => r.id))); }
  else if (op === 'すべて置換') extra = JSON.stringify(await h.ev(async () => { const g = window.__v3.grid(); g.openFind({ query: '名前', replace: true }); await new Promise((r) => setTimeout(r, 300)); return g.replaceAll('N'); }));
  else if (op === 'エクスポート') extra = JSON.stringify(await h.ev(() => { const g = window.__v3.grid(); const f = (s) => g.getExportData({ scope: s }).rows.map((r) => r[0]); return { view: f('view'), sel: f('selection'), raw: f('raw') }; }));
  else if (op === '行を挿入(ハンドル)') { await h.ev(() => window.__v3.grid().insertRows({ count: 1, after: 2 })); await h.wait(60); extra = await h.rows(); }
  else if (op === '並べ替え') { await h.ev(() => window.__v3.grid().applyState({ sort: [{ columnKey: 'qty', direction: 'desc' }] })); await h.wait(80); extra = await h.ev(() => [...document.querySelectorAll('.ssg-center-pane .ssg-body-row')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((r) => `${r.dataset.rowKey}${r.className.includes('removed') ? '(消)' : ''}`).join(',')); }
  await h.wait(200); return `選択 ${s.sel} ${extra}\n   ${await wr(h)}\n   qty ${await vals(h, 'qty')} | note ${await vals(h, 'note')} | ${await undoAll(h)}`;
});
// 結合(分類で縦に結ぶ) + いろいろ
const sp = { rows: 12, span: true, fill: true, find: true, tc: true, newRow: true };
for (const op of ['打つ', 'Delete', 'paste 1 つ', 'paste 2 つ', 'fill 横', 'fill 縦', '置換', '取り消し', '切り取り→貼る', '並べ替えて打つ', '範囲をはみ出して消す']) S(`結合(3・4・5 = B)に ${op}`, sp, async (h) => {
  await h.click(3, 'cat'); await h.wait(60); const s = await h.snap(); let x = '';
  const opt = async () => { await h.k.type('D'); await h.wait(60); await h.k.press('Enter'); };
  if (op === '打つ') await opt(); else if (op === 'Delete') await h.k.press('Delete'); else if (op === 'paste 1 つ') await h.paste('D'); else if (op === 'paste 2 つ') await h.paste('D\nA');
  else if (op.startsWith('fill')) { const p = await pick(h, '.ssg-fill-handle'); if (!p) return 'なし'; await h.m.move(p.x, p.y); await h.m.down(); if (op === 'fill 横') { await h.m.move(p.x + 30, p.y); await h.m.move(p.x + 90, p.y, { steps: 3 }); } else { await h.m.move(p.x, p.y + 30); await h.m.move(p.x, p.y + 100, { steps: 3 }); } await h.wait(60); await h.m.up(); }
  else if (op === '置換') x = JSON.stringify(await h.ev(async () => { const g = window.__v3.grid(); g.openFind({ query: 'B', replace: true }); await new Promise((r) => setTimeout(r, 300)); return g.replaceAll('D'); }));
  else if (op === '取り消し') { await opt(); await h.wait(100); await h.ev(() => window.__v3.grid().revertChanges([4])); await h.wait(100); }
  else if (op === '切り取り→貼る') { await h.k.press('Control+x'); await h.wait(80); await h.click(9, 'cat'); await h.k.press('Control+v'); }
  else if (op === '並べ替えて打つ') { await h.ev(() => window.__v3.grid().applyState({ sort: [{ columnKey: 'qty', direction: 'asc' }] })); await h.wait(100); x = await h.ids(); await h.click(4, 'cat').catch(() => { x += ' 隠れ'; }); await opt(); }
  else { await sel(h, 4, 'price', 6, 'tags'); await h.wait(60); x = (await h.snap()).sel; await h.k.press('Delete'); }
  await h.wait(150); return `選択 ${s.sel} ${x}\n   ${await wr(h)}\n   cat ${await vals(h, 'cat')} | ${await undoAll(h)}`;
});
await scenes(list);