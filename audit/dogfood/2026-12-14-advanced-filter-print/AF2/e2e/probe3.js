const { open, waitRows } = require('./lib');
(async () => {
  const { browser, page } = await open('/');
  await waitRows(page);
  console.log(await page.evaluate(() => document.querySelectorAll('.ssg-body-row')[2].outerHTML.slice(0, 800)));
  await browser.close();
})();
