const { open, counts } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open();
  console.log('counts', await counts(page));
  await page.screenshot({ path: '../shots/t0-initial.png' });
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
