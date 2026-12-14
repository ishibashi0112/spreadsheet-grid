const { open, waitRows } = require('./lib');
(async () => {
  const { browser, page } = await open('/');
  await waitRows(page);
  console.log(await page.evaluate(() => [...document.querySelectorAll('[class*="bar"]')].map((e) => e.className).filter((c, i, a) => a.indexOf(c) === i).slice(0, 30)));
  await browser.close();
})();
