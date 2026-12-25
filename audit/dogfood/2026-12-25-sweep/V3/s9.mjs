import { scenes } from './scn.mjs';
const insTop = (h) => h.ev(() => { const v = window.__v3; v.host.setRows([{ ...v.rows()[0], id: 99, name: '新着', qty: 1000 }, ...v.rows()]); });
const del = (id) => (h) => h.ev((id) => { const v = window.__v3; v.host.setRows(v.rows().filter((r) => r.id !== id)); }, id);
const colRm = (c) => (h) => h.ev((c) => { const v = window.__v3; v.host.setColumns(v.host.getColumns().filter((x) => x.key !== c)); }, c);
const e = (n) => (h) => h.op({ op: 'ext', name: n, a: 0, b: 0 });
const wr = async (h) => (await h.evs()).filter((x) => x.type === 'rows' || x.type === 'columns').map((x) => x.type === 'columns' ? 'columns' : JSON.stringify([x.cells, x.added, x.removed])).join(' ');
const st = (h) => h.ev(() => { const s = window.__v3.grid().getState(); return JSON.stringify({ sort: s.sort, f: s.filters?.columnFilters, vis: s.columnVisibility, order: s.columnOrder }); });
const colsNow = (h) => h.ev(() => window.__v3.host.getColumns().map((c) => `${c.key}${c.pinned ? `(${c.pinned})` : ''}${c.visible === false ? '(隠)' : ''}`).join(','));
const clickText = async (h, t, sel = 'button,[role="menuitem"],[role="option"],label') => { const p = await h.ev(([t, sel]) => { const o = [...document.querySelectorAll(sel)].find((x) => x.textContent.replace(/\s+/g, '').includes(t) && x.getBoundingClientRect().width > 0 && !x.disabled); if (!o) return null; const b = o.getBoundingClientRect(); return { x: b.left + Math.min(20, b.width / 2), y: b.top + b.height / 2 }; }, [t, sel]); if (!p) return false; await h.m.click(p.x, p.y); await h.wait(100); return true; };
const popups = (h) => h.ev(() => [...document.querySelectorAll('[role="menu"],[role="dialog"],.ssg-popover,[class*="popover"]')].filter((x) => x.getBoundingClientRect().width > 0).map((x) => x.className.split(' ')[0]).join(','));
const list = []; const S = (n, cfg, fn) => list.push([n, cfg, fn]);
const hdr = (h, c) => h.ev((c) => { const el = document.querySelector(`.ssg-header-cell[data-ssg-col-key="${c}"]`); const b = el.getBoundingClientRect(); return { x: b.left + 25, y: b.top + b.height / 2, r: b.right }; }, c);
const INTS = [['列を逆順', e('colReverse')], ['その列を消す', colRm('qty')], ['その列を隠す', (h) => h.ev(() => { const v = window.__v3; v.host.setColumns(v.host.getColumns().map((c) => c.key === 'qty' ? { ...c, visible: false } : c)); })], ['上に 1 行', insTop], ['空', e('empty')], ['remount', e('remount')], ['列が 0', e('colNone')]];
for (const [n, f] of INTS) {
  for (const item of ['昇順', '左に固定', '非表示']) S(`数量の列メニューを開いたまま ${n} → 「${item}」`, { rows: 6 }, async (h) => {
    await h.click(2, 'qty'); await h.k.press('Alt+ArrowDown'); await h.wait(150); const p0 = await popups(h); await f(h); await h.wait(100); const p1 = await popups(h);
    if (item === '左に固定') await clickText(h, '固定'); const ok = await clickText(h, item === '左に固定' ? '左' : item, '[role^="menuitem"]'); return `${p0} → ${p1} 押せた ${ok} | ${await st(h)} | ${await colsNow(h)} | ${await wr(h)}`;
  });
  S(`数量のフィルターを開いて打つ途中 ${n} → 適用`, { rows: 6 }, async (h) => {
    await h.click(2, 'qty'); const b = ''; await h.k.press('Alt+ArrowDown'); await h.wait(150); await clickText(h, 'フィルター', '[role^="menuitem"]'); await h.wait(250); const p0 = await popups(h);
    await h.k.type('>1'); await f(h); await h.wait(100); await h.k.type('0'); await h.k.press('Enter'); await h.wait(150); return `${b.slice(0, 120)} | ${p0} → ${await popups(h)} | ${await st(h)} | ${await wr(h)} ${JSON.stringify(await h.snap())}`;
  });
  S(`数量の列ドラッグの途中 ${n}`, { rows: 6 }, async (h) => {
    const b0 = await colsNow(h); { const t0 = await hdr(h, 'qty'); await h.m.move(t0.x, t0.y); await h.wait(250); } const g = await h.ev(() => window.__v3.pickEl('.ssg-header-cell[data-ssg-col-key="qty"] [class*="grip"]', 0) ?? window.__v3.pickEl('.ssg-header-cell[data-ssg-col-key="qty"] .ssg-header-drag-handle', 0)); if (!g) return `掴み手なし ${await h.ev(() => document.querySelector('.ssg-header-cell[data-ssg-col-key="qty"]').innerHTML.slice(0, 300))}`; const t = await hdr(h, 'tags');
    await h.m.move(g.x, g.y); await h.m.down(); await h.m.move(g.x + 40, g.y, { steps: 3 }); await f(h); await h.wait(80); await h.m.move(t.r - 10, g.y, { steps: 4 }); await h.wait(50); await h.m.up(); await h.wait(100); return `${b0}\n   → ${await colsNow(h)} | 残骸 ${await h.ev(() => document.querySelectorAll('.ssg-col-drag-float,[class*="drag-ghost"],[class*="drop-indicator"],[class*="drag-indicator"]').length)}`;
  });
  S(`数量の列幅を引く途中 ${n}`, { rows: 6 }, async (h) => {
    const t = await hdr(h, 'qty'); await h.m.move(t.r - 2, t.y); await h.m.down(); await h.m.move(t.r + 20, t.y, { steps: 3 }); await f(h); await h.wait(80); await h.m.move(t.r + 40, t.y, { steps: 3 }); await h.m.up(); await h.wait(100); return h.ev(() => JSON.stringify(window.__v3.grid().getState().columnWidths));
  });
  S(`セルの右クリックメニューを開いたまま ${n} → 昇順`, { rows: 6, notes: true }, async (h) => { const c = await h.cell(3, 'qty'); await h.m.click(c.x, c.y, { button: 'right' }); await h.wait(120); await f(h); await h.wait(100); const p1 = await popups(h); const ok = await clickText(h, '降順', '[role^="menuitem"]'); return `${p1} 押せた ${ok} ${await st(h)} ${JSON.stringify(await h.snap())}`; });
}
await scenes(list);