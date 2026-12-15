// 列のチップの × / チップの帯のすべてクリア / パネルのすべてクリアの後のフォーカス(plain = 詳細フィルターなし)
const { open, active, counts } = require('./lib.cjs');
(async () => {
  const label = process.argv[2] || 'x';
  const { browser, page, consoleMsgs } = await open({ query: '?plain=1' });
  const out = [];
  const setF = () => page.evaluate(() => window.__af1.grid().applyState({ filters: { globalText: '', columnFilters: { product: { kind: 'text', value: 'Mac' }, region: { kind: 'select', value: '関東' } } } }));
  await setF(); await page.waitForTimeout(400);
  await page.locator('.ssg-filter-chip-clear').first().click(); await page.waitForTimeout(400);
  out.push('after chip x: ' + await active(page) + ' ' + JSON.stringify(await counts(page)));
  await setF(); await page.waitForTimeout(400);
  await page.click('.ssg-filter-chip-bar-clear-all'); await page.waitForTimeout(400);
  out.push('after chipbar clear all: ' + await active(page));
  await setF(); await page.waitForTimeout(400);
  await page.evaluate(() => window.__af1.grid().openFilterManager && window.__af1.grid().openFilterManager());
  await page.waitForTimeout(500);
  const btn = page.locator('.ssg-filter-manage-clear-all');
  if (await btn.count()) { await btn.click(); await page.waitForTimeout(400); out.push('after panel clear all: ' + await active(page)); } else out.push('panel not opened');
  out.push('console: ' + JSON.stringify(consoleMsgs.filter((m) => !m.includes('[vite]') && !m.includes('React DevTools'))));
  console.log(out.join('\n'));
  require('fs').writeFileSync(`../shots/focus-${label}.txt`, out.join('\n'));
  await browser.close();
})();
