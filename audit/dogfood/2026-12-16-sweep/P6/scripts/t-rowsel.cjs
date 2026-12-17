// 行のチェックボックスを 2 つ続けて押す。usage: node t-rowsel.cjs <port> [gapMs]
const L = require('./lib.cjs');
const port = process.argv[2];
const gap = Number(process.argv[3] || 150);
(async () => {
  const c = await L.open({ base: `http://localhost:${port}/`, gridExpr: 'window.__app.grid', label: 'tmp-rowsel-' + port });
  const { page } = c;
  await page.evaluate(() => (window.__log.length = 0));
  const b1 = await page.locator('[data-row-key="seed-13"] .ssg-row-checkbox').first().boundingBox();
  const b2 = await page.locator('[data-row-key="seed-14"] .ssg-row-checkbox').first().boundingBox();
  console.log('boxes', JSON.stringify(b1), JSON.stringify(b2));
  await page.mouse.click(b1.x + b1.width / 2, b1.y + b1.height / 2);
  await page.waitForTimeout(gap);
  const top = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e && (e.className + ' ' + (e.closest('[data-row-key]')||{}).getAttribute?.('data-row-key')); }, [b2.x + b2.width / 2, b2.y + b2.height / 2]);
  console.log('top at b2', top);
  await page.mouse.click(b2.x + b2.width / 2, b2.y + b2.height / 2);
  await page.waitForTimeout(500);
  const log = await page.evaluate(() => window.__log.map((l) => l.name + ' ' + JSON.stringify(l.arg)).join('\n'));
  console.log(log.slice(0, 3000));
  console.log('checked:', await page.evaluate(() => [...document.querySelectorAll('.ssg-row-checkbox[aria-checked="true"]')].map((e) => e.closest('[data-row-key]')?.getAttribute('data-row-key'))));
  await c.done();
})();
