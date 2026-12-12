// 本番ビルドで重い操作の時間を測る(multiRangeSelection なしの表)
// node perf.cjs <baseUrl> <rows> [mode]
const { chromium } = require('playwright');
const [, , BASE, N, MODE = 'default'] = process.argv;

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, reducedMotion: 'reduce' });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin });
  const page = await context.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
  await page.goto(`${BASE}/?mode=${MODE}&n=${N}`);
  await page.waitForSelector('[role="gridcell"]');
  await page.waitForTimeout(1500);
  const res = {};
  const cell = async (r, k) => page.evaluate(({ r, k }) => {
    const el = document.querySelector(`.ssg-body-row[data-row-index="${r}"] [data-ssg-col-key="${k}"]`);
    const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  }, { r, k });
  const colHeader = async (k) => page.evaluate((k) => {
    const el = document.querySelector(`[role="columnheader"][data-ssg-col-key="${k}"] .ssg-header-label`);
    const b = el.getBoundingClientRect(); return { x: b.left + 10, y: b.top + b.height / 2 };
  }, k);

  // 1) 列見出しを押して選択範囲の集計が出るまで
  await page.evaluate(() => window.__log.splice(0));
  let p = await colHeader('qty');
  let t0 = Date.now();
  await page.mouse.click(p.x, p.y);
  await page.waitForFunction(() => /合計/.test(document.querySelector('.ssg-bar--bottom')?.innerText ?? ''), null, { timeout: 60000, polling: 16 });
  res.colAggregate = Date.now() - t0;
  // 2) 列を Delete
  t0 = Date.now();
  await page.keyboard.press('Delete');
  await page.waitForFunction(() => window.__log.some((e) => e.t === 'rows'), null, { timeout: 60000, polling: 16 });
  res.colDelete = Date.now() - t0;
  await page.evaluate(() => window.__log.splice(0));
  t0 = Date.now();
  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => window.__log.some((e) => e.t === 'rows'), null, { timeout: 60000, polling: 16 });
  res.undo = Date.now() - t0;
  // 3) Ctrl+A → コピー
  p = await cell(2, 'qty');
  await page.mouse.click(p.x, p.y);
  await page.keyboard.press('Control+a');
  await page.evaluate(() => navigator.clipboard.writeText('<x>'));
  t0 = Date.now();
  await page.keyboard.press('Control+c');
  await page.waitForFunction(async () => (await navigator.clipboard.readText()) !== '<x>', null, { timeout: 60000, polling: 50 });
  res.copyAll = Date.now() - t0;
  // 4) 3 列を引いて Delete
  await page.keyboard.press('Escape');
  const a = await colHeader('qty'); const b = await colHeader('discount');
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 5 }); await page.mouse.up();
  await page.evaluate(() => window.__log.splice(0));
  t0 = Date.now();
  await page.keyboard.press('Delete');
  await page.waitForFunction(() => window.__log.some((e) => e.t === 'rows'), null, { timeout: 60000, polling: 16 });
  res.cols3Delete = Date.now() - t0;
  // 5) セルの上で引く(60 回の pointermove)
  const c1 = await cell(1, 'customer'); const c2 = await cell(15, 'discount');
  await page.mouse.move(c1.x, c1.y); await page.mouse.down();
  t0 = Date.now();
  await page.mouse.move(c2.x, c2.y, { steps: 60 });
  await page.mouse.up();
  res.drag60 = Date.now() - t0;
  console.log(JSON.stringify({ base: BASE, n: N, ...res, errs: errs.slice(0, 3) }));
  await browser.close();
})();
