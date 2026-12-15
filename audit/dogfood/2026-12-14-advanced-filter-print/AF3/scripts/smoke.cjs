const { open } = require('./lib.cjs');
(async () => {
  const { browser, page, logs, loadMs } = await open('fail=0');
  console.log('loadMs', loadMs);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: '/tmp/dogfood-afp/AF3/shots/smoke.png' });
  console.log(await page.evaluate(() => JSON.stringify(window.__af3.grid.getRowCounts())));
  console.log(logs.join('\n'));
  await browser.close();
})();
