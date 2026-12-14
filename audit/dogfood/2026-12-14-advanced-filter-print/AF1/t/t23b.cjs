const { open } = require('./lib.cjs');
(async () => {
  const { browser, page } = await open({ viewport: { width: 400, height: 760 } });
  await page.evaluate(() => window.__af1.grid().openAdvancedFilter());
  await page.waitForTimeout(800);
  const info = await page.evaluate(() => { const a = document.querySelector('.ssg-advanced-filter-apply'); const r = a.getBoundingClientRect(); const body = document.querySelector('.ssg-toolpanel-body'); return { apply: [Math.round(r.top), Math.round(r.bottom)], body: body && [body.scrollHeight, body.clientHeight, getComputedStyle(body).overflowY], panelBottom: Math.round(document.querySelector('.ssg-toolpanel').getBoundingClientRect().bottom) }; });
  console.log(JSON.stringify(info));
  await page.locator('.ssg-advanced-filter-apply').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: '../shots/t23-narrow-scrolled.png' });
  await browser.close();
})();
