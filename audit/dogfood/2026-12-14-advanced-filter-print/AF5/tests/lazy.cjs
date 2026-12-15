const L = require('./lib.cjs');
(async () => {
  const { browser, page } = await L.open(`http://127.0.0.1:5815/?fail=0`);
  const reqs = [];
  page.on('request', (r) => { if (/assets\//.test(r.url())) reqs.push(`${(performance.now() | 0)} ${r.url().split('/').pop()}`); });
  await page.waitForSelector('.ssg-root', { timeout: 20000 });
  await L.sleep(5000);
  console.log('after 5s idle:\n' + reqs.join('\n'));
  const t0 = Date.now();
  await page.evaluate(() => window.__grid.openAdvancedFilter());
  await page.waitForSelector('.ssg-advanced-filter');
  console.log('builder shown after', Date.now() - t0, 'ms; active', await L.active(page));
  console.log(reqs.slice(-2).join('\n'));
  await browser.close();
})();
