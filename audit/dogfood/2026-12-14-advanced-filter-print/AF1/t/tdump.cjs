const { open } = require('./lib.cjs');
(async () => {
  const { browser, page } = await open();
  await page.click('[data-testid=open-adv]'); await page.waitForTimeout(300);
  await page.click('[role=tab] >> text=列'); await page.waitForTimeout(300);
  console.log((await page.$eval('[role=tabpanel]', (e) => e.outerHTML)).replace(/></g, '>\n<').slice(0, 2500));
  await browser.close();
})();
