// 行が少ない表で、終わりのつまみを最後の行の下まで引く
import { chromium, devices, open, sleep, done, check } from './lib.mjs';
const b = await chromium.launch();
for (const dev of ['Pixel 7', 'iPhone 13']) for (const n of [2, 5]) {
  const t = await open(b, devices[dev], '/?edit=cell'); await t.toLines();
  await t.page.evaluate((n) => window.__app.setLines((r) => r.slice(0, n)), n); await sleep(300);
  const c = await t.show('lines', 'J10001-1', '品番'); await t.tap(c.x, c.y);
  const h = (await t.handles()).find((x) => /--end/.test(x.c));
  const r = [];
  await t.send('touchStart', [[h.x, h.y]]); await sleep(60);
  const last = await t.cell('lines', `J10001-${n}`, '品番'); const bottom = last.top + last.h;
  for (const dy of [-20, 4, 10, 20, 40, 80, 120]) { for (let i = 0; i < 3; i++) { await t.send('touchMove', [[h.x + i * 0.3, bottom + dy + i * 0.3]]); await sleep(30); } await sleep(80); r.push([dy, JSON.stringify((await t.sel('lines'))[0].range.end)]); }
  await t.shot(`05c-${dev[0]}${n}`);
  await t.send('touchEnd', []); await sleep(300);
  console.log(dev, n, '行 / つまみ x', h.x, r);
  // 同じことを右へ / マウスで
  await t.ctx.close();
}
// マウスの範囲のドラッグ(touch なし)
{ const ctx = await b.newContext({ viewport: { width: 1100, height: 800 } }); const page = await ctx.newPage(); await page.goto('http://localhost:7120/?edit=cell&touch=0'); await sleep(1500); await page.evaluate(() => { document.querySelector('#lines').scrollIntoView(); window.__app.setLines((r) => r.slice(0, 2)); }); await sleep(400);
  const c = await page.evaluate(() => { const e = [...document.querySelectorAll('#lines [data-row-key="J10001-1"] [role=gridcell]')].find((x) => x.textContent.startsWith('P-')); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await page.mouse.move(...c); await page.mouse.down(); const out = []; for (const dy of [30, 60, 100, 140]) { await page.mouse.move(c[0], c[1] + dy, { steps: 3 }); await sleep(80); out.push([dy, JSON.stringify((await page.evaluate(() => window.__app.lines.current.getSelectionRanges()))[0]?.range.end)]); } await page.mouse.up(); console.log('mouse', out); }
await b.close(); process.exit(0);
