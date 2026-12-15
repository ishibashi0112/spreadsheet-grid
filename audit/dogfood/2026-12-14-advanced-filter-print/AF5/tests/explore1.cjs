const { open, sleep } = require('./lib.cjs');
(async () => {
  const { browser, page, logs } = await open(process.argv[2] ?? 'http://127.0.0.1:5815/');
  await page.waitForSelector('.ssg-root', { timeout: 20000 });
  await sleep(800);
  await page.screenshot({ path: '../shots/01-initial.png' });
  await page.click('[data-test=open-af]');
  await sleep(1200);
  await page.screenshot({ path: '../shots/02-af-open.png' });
  const info = await page.evaluate(() => ({ active: document.activeElement?.outerHTML.slice(0, 300), exp: Object.keys(window.__grid.getExportData({ scope: 'view' })) }));
  console.log(JSON.stringify(info, null, 1));
  const html = await page.evaluate(() => { const el = document.querySelector('[class*=advanced]') ?? document.querySelector('[role=dialog]'); return el ? el.outerHTML.slice(0, 6000) : 'none'; });
  console.log(html);
  console.log(logs.join('\n'));
  await browser.close();
})();
