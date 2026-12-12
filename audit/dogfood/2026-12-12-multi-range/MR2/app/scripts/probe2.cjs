const L = require('./lib.cjs');
(async () => {
  const { browser, page, logs } = await L.open({});
  await L.waitForGrid(page);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/probe2.png' });
  const info = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('[data-ssg-col-key="sku"]')].slice(0, 12);
    return cells.map((c) => ({ t: c.textContent, sw: c.querySelector('.ssg-cell-value')?.scrollWidth, cw: c.querySelector('.ssg-cell-value')?.clientWidth, w: c.getBoundingClientRect().width }));
  });
  console.log(JSON.stringify(info));
  console.log(logs.join('\n'));
  await browser.close();
})();
