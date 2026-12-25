// 入れ忘れ(開発サーバー): 警告と動き
import { chromium, devices, open, sleep } from './lib.mjs';
const b = await chromium.launch();
for (const lack of ['', 'touch', 'context', 'standard', 'fill']) { const t = await open(b, devices['Pixel 7'], '/?edit=cell' + (lack ? '&lack=' + lack : '')); await sleep(1500); await t.toLines(); console.log(`=== lack=${lack || 'なし'}`);
  for (const l of t.page.logs.filter((l) => !/vite|DevTools/.test(l))) console.log('  LOG', l.slice(0, 420).replace(/\n/g, ' // '));
  t.page.logs.length = 0; let c = await t.cell('lines', 'J10001-3', '品番'); await t.long(c.x, c.y); const vis = () => t.page.evaluate(() => [...document.querySelectorAll('[class*="ssg-touch-handle--"]')].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((e) => e.className.match(/--(\w+)/)[1]).join());
  console.log('  明細の長押し bar', (await t.bar())?.items.map((i) => i.t).join() ?? null, 'sheet', (await t.sheet())?.items.map((i) => i.t).join() ?? null, 'つまみ', await vis(), JSON.stringify(await t.sel('lines'))); await t.tap(200, 725); c = await t.cell('lines', 'J10001-5', '品番'); await t.tap(c.x, c.y); console.log('  タップのつまみ', await vis());
  await t.page.evaluate(() => document.querySelector('#scroller').scrollTo(0, 0)); await sleep(300); c = await t.cell('orders', 'J10003', '得意先'); await t.long(c.x, c.y); await sleep(300); console.log('  受注の長押し bar', (await t.bar())?.items.map((i) => i.t).join() ?? null, 'sheet', (await t.sheet())?.items.map((i) => i.t).join() ?? null, 'log', (await t.log()).slice(-2)); await t.shot('09-' + (lack || 'none')); if (lack === 'standard' && await t.sheet()) { await t.press('sheet', '栄光堂 へ電話する'); console.log('  押した', (await t.log()).slice(-1)); }
  for (const l of t.page.logs) console.log('  LOG2', l.slice(0, 300)); await t.ctx.close(); }
await b.close(); process.exit(0);
