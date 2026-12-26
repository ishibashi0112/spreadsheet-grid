// フィルのあとのボタン: 列が全部見えているとき。ボタンの中のいろいろな位置を押す
import { chromium, devices, open, sleep, done, check } from './lib.mjs';
const b = await chromium.launch();
const t = await open(b, devices['Pixel 7'], '/?edit=cell');
await t.toLines();
const H = async (k) => (await t.handles()).filter((h) => h.c.endsWith(`handle--${k}`)).pop();
const opt = () => t.page.evaluate(() => { const e = document.querySelector('.ssg-fill-options'); if (!e) return null; const r = e.getBoundingClientRect(); const hit = (fx, fy) => { const x = document.elementFromPoint(r.x + r.width * fx, r.y + r.height * fy); return x?.className || x?.tagName; }; return { x: r.x, y: r.y, w: r.width, h: r.height, at: [hit(0.1, 0.2), hit(0.3, 0.3), hit(0.5, 0.5), hit(0.9, 0.5)] }; });
for (const [fx, fy] of [[0.2, 0.4], [0.35, 0.5], [0.5, 0.5], [0.8, 0.5]]) {
  const c = await t.cell('lines', 'J10001-3', '品番'); await t.tap(c.x, c.y); const f = await H('fill'); const dn = await t.cell('lines', 'J10001-6', '品番');
  await t.drag(f.x, f.y, f.x, dn.y + 8, { hold: 220 }); await sleep(700);
  const o = await opt(); if (fx === 0.2) { await t.shot('03d-after'); console.log(o, await H('end'), (await t.lines()).slice(2, 6).map((r) => r.code)); }
  await t.tap(o.x + o.w * fx, o.y + o.h * fy); await sleep(400);
  const items = await t.page.evaluate(() => [...document.querySelectorAll('.ssg-fill-menu button')].map((e) => { const r = e.getBoundingClientRect(); return [e.textContent, r.x + r.width / 2, r.y + r.height / 2, r.height]; }));
  console.log('押した位置', fx, fy, 'メニュー', items.length ? '開いた' : '開かない', JSON.stringify(await t.sel('lines')));
  if (fx === 0.8 && items.length) { await t.shot('03d-menu'); const it = items.find((i) => /コピー/.test(i[0])); await t.tap(it[1], it[2]); await sleep(400); console.log((await t.lines()).slice(2, 6).map((r) => r.code)); }
  await t.page.evaluate(() => document.activeElement?.blur()); await t.page.keyboard.press('Escape'); await sleep(200);
  await t.page.evaluate(() => { const l = window.__app.lines.current; while (l.canUndo?.() ?? false) l.undo(); l.undo(); }); await sleep(300);
}
await done(b);
