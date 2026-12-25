// フィルのあとの選び直しのボタン(コピーに直す): 指とマウス
import { chromium, devices, open, sleep, done, check } from './lib.mjs';
const b = await chromium.launch();
const t = await open(b, devices['Pixel 7'], '/?edit=cell');
await t.toLines();
const H = async (k) => (await t.handles()).filter((h) => h.c.endsWith(`handle--${k}`)).pop();
const c = await t.cell('lines', 'J10001-3', '品名'); await t.tap(c.x, c.y); const f = await H('fill'); const dn = await t.cell('lines', 'J10001-6', '品名');
await t.drag(f.x, f.y, f.x, dn.y + 8, { hold: 220 }); await sleep(600);
const els = () => t.page.evaluate(() => [...document.querySelectorAll('[class*="ssg-fill"], [class*="autofill"]')].map((e) => { const r = e.getBoundingClientRect(); return [e.className, e.tagName, getComputedStyle(e).visibility, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }));
console.log(await els()); await t.shot('03c-after-fill');
const btn = (await els()).find((e) => e[1] === 'BUTTON');
if (btn) { await t.tap(btn[3] + btn[5] / 2, btn[4] + btn[6] / 2); await sleep(400); await t.shot('03c-menu'); console.log(await els(), await t.page.evaluate(() => [...document.querySelectorAll('.ssg-menu-item, [role=menuitemradio]')].map((e) => { const r = e.getBoundingClientRect(); return [e.textContent, r.x, r.y, r.width, r.height]; })));
  const it = await t.page.evaluate(() => { const e = [...document.querySelectorAll('[role=menuitemradio], .ssg-menu-item')].find((x) => /コピー/.test(x.textContent)); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  if (it) { await t.tap(...it); await sleep(400); console.log((await t.lines()).slice(2, 6).map((r) => r.name)); } }
await done(b);
