// ページ送りを繰り返したときのメモリ
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1500, height: 950 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const heap = async () => { for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage'); const h = await cdp.send('Runtime.getHeapUsage'); return +(h.usedSize / 1048576).toFixed(2); };
  await page.goto('http://127.0.0.1:5501/');
  await page.locator('[data-testid="orders-main"] .ssg-body-row[data-row-key="L000001"]').first().waitFor();
  await page.waitForTimeout(1500);
  const out = [await heap()];
  const mode = process.argv[2] || 'api';
  for (let round = 0; round < 4; round++) {
    for (let i = 0; i < 30; i++) {
      if (mode === 'api') await page.evaluate((p) => window.__app.main().setPage(p), (i % 30) + 1);
      else await page.locator('[data-testid="orders-main"] button[aria-label="次のページ"]').first().click();
      await page.waitForTimeout(40);
    }
    await page.evaluate(() => window.__app.main().setPage(0));
    await page.waitForTimeout(300);
    out.push(await heap());
  }
  console.log(mode, JSON.stringify(out));
  await browser.close();
})();
