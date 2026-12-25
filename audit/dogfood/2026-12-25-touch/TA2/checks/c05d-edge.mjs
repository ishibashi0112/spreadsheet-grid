// 表の右端に近い列のつまみを、まっすぐ下へ引く(横へは動かさない)
import { chromium, devices, open, sleep } from './lib.mjs';
const b = await chromium.launch();
for (const dev of ['Pixel 7', 'iPhone 13']) for (const col of ['品番', '品名']) for (const secs of [0.5, 1.5]) {
  const t = await open(b, devices[dev], '/?edit=cell'); await t.toLines();
  const c = await t.cell('lines', 'J10001-1', col); await t.tap(c.x, c.y);
  const h = (await t.handles()).find((x) => /--end/.test(x.c));
  const root = await t.page.evaluate(() => { const r = document.querySelector('#lines .ssg-scroll-container').getBoundingClientRect(); return [r.x, r.right]; });
  await t.send('touchStart', [[h.x, h.y]]); await sleep(40);
  const n = Math.round(secs * 40); for (let i = 1; i <= n; i++) { await t.send('touchMove', [[h.x + (i % 2), h.y + (108 * i) / n]]); await sleep(20); }
  const mid = (await t.sel('lines'))[0].range; await t.shot(`05d-${dev[0]}-${col}-${secs}`); await t.send('touchEnd', []); await sleep(300);
  console.log(dev, col, `${secs}s`, 'つまみ x', h.x, '表の右端', root[1], 'セルの右端', c.left + c.w, '→', JSON.stringify((await t.sel('lines'))[0].range), 'scrollLeft', await t.page.evaluate(() => document.querySelector('#lines .ssg-scroll-container').scrollLeft));
  await t.ctx.close();
}
// 比べる: マウスで同じ所をまっすぐ下へ
{ const ctx = await b.newContext({ viewport: { width: 412, height: 839 } }); const page = await ctx.newPage(); await page.goto('http://localhost:7120/?edit=cell&touch=0'); await sleep(1500); await page.evaluate(() => document.querySelector('#lines').scrollIntoView()); await sleep(300);
  const c = await page.evaluate(() => { const e = [...document.querySelectorAll('#lines [data-row-key="J10001-1"] [role=gridcell]')].find((x) => x.textContent.startsWith('部材')); const r = e.getBoundingClientRect(); return [r.right, r.y + r.height / 2]; });
  for (const off of [8, 60]) { await page.mouse.move(c[0] - off, c[1]); await page.mouse.down(); for (let i = 1; i <= 60; i++) { await page.mouse.move(c[0] - off, c[1] + (108 * i) / 60); await sleep(20); } await page.mouse.up(); console.log('mouse 右端から', off, JSON.stringify((await page.evaluate(() => window.__app.lines.current.getSelectionRanges()))[0]?.range)); await page.evaluate(() => { document.querySelector('#lines .ssg-scroll-container').scrollLeft = 0; }); await sleep(200); } }
await b.close(); process.exit(0);
