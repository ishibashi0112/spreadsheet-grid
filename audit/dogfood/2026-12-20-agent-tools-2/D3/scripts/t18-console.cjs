const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  for (const path of ['/', '/?cfg=b', '/?cfg=c', '/?cfg=d', '/lite', '/lite?cols=1', '/?webmcp=1']) {
    const page = await browser.newPage();
    const logs = [];
    page.on('console', (m) => logs.push(`[${m.type()}] ${m.text().slice(0, 200)}`));
    page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
    await page.goto('http://localhost:5303' + path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const rows = await page.locator('[role="row"]').count();
    console.log(path, 'rows', rows, 'logs', JSON.stringify(logs));
    await page.close();
  }
  await browser.close();
})();