const { chromium } = require('playwright');
(async () => {
  const base = process.argv[2] ?? 'http://localhost:3502';
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.locator('.ssg-body-row').first().waitFor();
  await page.waitForTimeout(500);
  console.log(await page.evaluate(() => {
    const f = (sel) => { const e = document.querySelector(sel); return e ? [sel, getComputedStyle(e).fontSize, Math.round(e.getBoundingClientRect().height)] : [sel, null]; };
    return [Array.from(document.querySelectorAll('input')).filter(e=>!e.closest('[data-ssg-header-filter-key]')).map(e=>[e.className, e.type, getComputedStyle(e).fontSize]), f('[data-ssg-header-filter-key="name"] input'), f('[data-ssg-header-filter-key="name"] button'), f('[data-ssg-header-filter-key="team"] button')];
  }));
  await browser.close();
})();
