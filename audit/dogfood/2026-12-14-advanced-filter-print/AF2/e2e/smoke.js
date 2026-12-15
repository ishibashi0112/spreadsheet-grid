const { open, waitRows } = require('./lib');
(async () => {
  const { browser, page, logs } = await open('/');
  await waitRows(page);
  await page.screenshot({ path: '../shots/01-home.png' });
  console.log(await page.evaluate(() => ({ rows: window.__af2.rows().length, state: window.__af2.grid().getState().filters })));
  console.log(logs.join('\n'));
  await browser.close();
})();
