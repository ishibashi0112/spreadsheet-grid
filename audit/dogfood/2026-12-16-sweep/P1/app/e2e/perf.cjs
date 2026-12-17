// 本番のビルドで速さとメモリ(CDP)
const { chromium } = require('playwright');
const { clickCell } = require('./lib.cjs');
(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1500, height: 950 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage'); const h = await cdp.send('Runtime.getHeapUsage'); return +(h.usedSize / 1048576).toFixed(1); };
  const msgs = [];
  page.on('console', (m) => { if (['warning', 'error'].includes(m.type())) msgs.push(m.text()); });
  page.on('pageerror', (e) => msgs.push('pageerror ' + e.message));
  const t0 = Date.now();
  await page.goto('http://127.0.0.1:5501/');
  await page.locator('[data-testid="orders-main"] .ssg-body-row[data-row-key="L000001"]').first().waitFor();
  const load = Date.now() - t0;
  await page.waitForTimeout(1500);
  const r = { load, heapLoad: await heap() };
  await page.evaluate(() => window.__app.setEditMode('cell'));
  // ページ送り 20 回(次へ)
  const next = page.locator('[data-testid="orders-main"] button[aria-label="次のページ"]').first();
  const pageTimes = [];
  for (let i = 0; i < 20; i++) {
    const first = await page.evaluate(() => document.querySelector('[data-testid="orders-main"] .ssg-body-row[data-row-key]')?.getAttribute('data-row-key'));
    const s = Date.now();
    await next.click();
    await page.waitForFunction((f) => document.querySelector('[data-testid="orders-main"] .ssg-body-row[data-row-key]')?.getAttribute('data-row-key') !== f, first);
    pageTimes.push(Date.now() - s);
  }
  r.pageMedian = pageTimes.sort((a, b) => a - b)[10];
  r.heapAfterPages = await heap();
  // ページ 1 へ戻して、すべて置換(127 セル)
  await page.evaluate(() => window.__app.main().setPage(0));
  await page.waitForTimeout(300);
  await clickCell(page, 'L000001', 'orderNo');
  await page.keyboard.press('Control+h'); await page.waitForTimeout(300);
  await page.keyboard.type('分納可'); await page.waitForTimeout(800);
  await page.locator('.ssg-find-bar input').nth(1).click();
  await page.keyboard.type('分納OK');
  const s2 = Date.now();
  await page.locator('.ssg-find-bar button', { hasText: 'すべて置換' }).click();
  await page.waitForFunction(() => window.__app.rows().filter((x) => x.note === '分納OK').length === 127);
  r.replaceAll = Date.now() - s2;
  await page.keyboard.press('Escape');
  r.heapAfterReplace = await heap();
  // 差分の表示(baseline)へ切り替え → changedOnly → 戻す
  const s3 = Date.now();
  await page.evaluate(() => window.__app.setViewMode('diff'));
  await page.waitForFunction(() => document.querySelector('[data-testid="orders-main"] .ssg-root--diff'));
  r.toDiff = Date.now() - s3;
  const s4 = Date.now();
  await page.evaluate(() => window.__app.setChangedOnly(true));
  await page.waitForFunction(() => window.__app.main().getPageInfo().rowCount === 127);
  r.changedOnly = Date.now() - s4;
  r.heapDiff = await heap();
  // 保存(遅延 0)
  await page.evaluate(() => { window.__app.setChangedOnly(false); window.__api.minDelay = 0; window.__api.maxDelay = 0; window.__api.failRate = 0; });
  await page.waitForTimeout(300);
  const s5 = Date.now();
  await page.locator('[data-testid="orders-main"] [data-testid="save"]').click();
  await page.waitForFunction(() => window.__app.main().getChanges().cellCount === 0);
  r.save127 = Date.now() - s5;
  r.heapAfterSave = await heap();
  r.console = msgs.length;
  console.log(JSON.stringify(r));
  await browser.close();
})();
