const { open, shot } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open();
  const r = page.locator('[data-testid="orders-main"]');
  await r.locator('[data-ssg-header-filter-key="status"] button').first().click();
  await page.waitForTimeout(800);
  const opts = await page.evaluate(() => [...document.querySelectorAll('select')].map((s) => [s.className, [...s.options].map((o) => o.value + '=' + o.textContent).join(',')]));
  console.log(JSON.stringify(opts, null, 0));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await r.locator('[data-ssg-header-filter-key="tags"] button').first().click();
  await page.waitForTimeout(800);
  const labels = await page.evaluate(() => [...document.querySelectorAll('label')].map((l) => l.textContent).filter((t) => t && t.length < 20).slice(0, 20));
  console.log('tags labels', JSON.stringify(labels));
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
