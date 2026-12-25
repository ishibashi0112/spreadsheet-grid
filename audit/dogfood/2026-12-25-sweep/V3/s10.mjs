import { scenes } from './scn.mjs';
const e = (n) => (h) => h.op({ op: 'ext', name: n, a: 0, b: 0 });
const insTop = (h) => h.ev(() => { const v = window.__v3; v.host.setRows([{ ...v.rows()[0], id: 99, name: '新着', qty: 1000 }, ...v.rows()]); });
const st = (h) => h.ev(() => JSON.stringify(window.__v3.grid().getState().filters?.columnFilters));
const foc = (h) => h.ev(() => { const a = document.activeElement; return `${a?.tagName}.${a?.className?.slice?.(0, 40)}=${a?.value ?? ''} pop${document.querySelectorAll('.ssg-filter-popover').length}`; });
const clickText = async (h, t, sel) => { const p = await h.ev(([t, sel]) => { const o = [...document.querySelectorAll(sel)].find((x) => x.textContent.replace(/\s+/g, '').includes(t) && x.getBoundingClientRect().width > 0 && !x.disabled); if (!o) return null; const b = o.getBoundingClientRect(); return { x: b.left + 20, y: b.top + b.height / 2 }; }, [t, sel]); if (!p) return false; await h.m.click(p.x, p.y); await h.wait(150); return true; };
const list = [];
for (const col of ['qty', 'name', 'cat', 'date']) for (const [n, f] of [['変化なし', async () => {}], ['上に 1 行', insTop], ['空', e('empty')], ['列を作り直す(中身は同じ)', e('colClone')], ['列を逆順', e('colReverse')], ['rows を作り直す', e('clone')], ['loading', e('loading')]])
  list.push([`${col} のフィルターで打つ途中 ${n}`, { rows: 12 }, async (h) => {
    await h.click(2, col); await h.k.press('Alt+ArrowDown'); await h.wait(150); await clickText(h, 'フィルター', '[role^="menuitem"]'); await h.wait(150); const a = await foc(h);
    await h.k.type(col === 'date' ? '2026' : '1'); await f(h); await h.wait(150); const b = await foc(h); await h.k.type(col === 'date' ? '-03-12' : '2'); const c = await foc(h); await h.k.press('Enter'); await h.wait(150); return `${a} → ${b} → ${c} → ${await foc(h)} ${await st(h)} ${JSON.stringify(await h.snap())}`;
  }]);
await scenes(list);