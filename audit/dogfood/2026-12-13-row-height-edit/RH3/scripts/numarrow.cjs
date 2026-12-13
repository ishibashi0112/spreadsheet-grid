const { chromium } = require('/opt/node-tools/node_modules/playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:5803/';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.goto(BASE + '?n=1000&' + (process.env.Q || ''));
  await page.waitForFunction(() => window.__rh3 && !document.querySelector('.ssg-root--loading') && document.querySelector('.ssg-body-row[data-row-index]:not([data-skeleton-row])'), null, { timeout: 60000 });
  await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 13, col: 5 }); g.focus(); });
  await page.waitForTimeout(150);
  const before = await page.evaluate(() => window.__rh3.getRows()[13].amount);
  await page.keyboard.press('F2'); await page.waitForTimeout(150);
  const ae = () => page.evaluate(() => `${document.activeElement.tagName}[${document.activeElement.type}] val=${document.activeElement.value}`);
  console.log('F2', await ae());
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(200);
  console.log('ArrowDown', await ae(), JSON.stringify(await page.evaluate(() => window.__rh3.gridRef.current.getActiveCell())));
  await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  console.log('amount', before, '->', await page.evaluate(() => window.__rh3.getRows()[13].amount));
  await browser.close();
})();
