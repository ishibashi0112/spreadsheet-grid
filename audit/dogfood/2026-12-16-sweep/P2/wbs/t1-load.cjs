const { open } = require('./lib-pw.cjs');
(async () => {
  const base = process.argv[2] ?? 'http://localhost:3502';
  const { browser, page, logs } = await open(base + '/');
  await page.locator('.ssg-body-row').first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'shots/01-load.png' });
  console.log('rows', await page.locator('.ssg-body-row').count());
  console.log(logs.join('\n'));
  await browser.close();
})();
