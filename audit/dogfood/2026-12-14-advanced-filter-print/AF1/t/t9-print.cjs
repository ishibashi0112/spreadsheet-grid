const fs = require('fs');
const { open, counts, viewIds, logs, clearLog, active } = require('./lib.cjs');
const hook = require('./printhook.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open({ init: hook });
  const g = (fn, arg) => page.evaluate(fn, arg);
  // 絞り込み: 詳細 + 列 → 3,000 行未満に
  await g(() => window.__af1.grid().applyState({ filters: { advancedFilter: { join: 'or', items: [{ columnKey: 'region', filter: { kind: 'set', values: ['四国'] } }, { not: true, columnKey: 'note', filter: { kind: 'text', value: '', mode: 'blank' } }] }, columnFilters: { status: { kind: 'select', value: '未確定' } } } }));
  await page.waitForTimeout(500);
  console.log('shown', (await counts(page)).shown);
  // 印刷: すべて(メニュー)
  await page.click('[data-testid=print-menu]'); await page.waitForTimeout(200);
  const before = await active(page);
  await page.click('[data-testid=print-all]');
  await page.waitForTimeout(1500);
  console.log('iframes', await g(() => [...document.querySelectorAll('iframe')].map((f) => f.outerHTML.slice(0, 200))));
  const prints = await g(() => window.__prints.map((p) => ({ len: p.html && p.html.length, t: p.t, err: p.error })));
  console.log('prints', JSON.stringify(prints));
  console.log('print msg', await page.textContent('[data-testid=print-message]'));
  const html = await g(() => window.__prints[0] && window.__prints[0].html);
  if (html) fs.writeFileSync('../shots/print-all.html', html);
  console.log('active during print', await active(page));
  // afterprint を送る
  await g(() => window.__lastPrintWin && window.__lastPrintWin.dispatchEvent(new Event('afterprint')));
  await page.waitForTimeout(500);
  console.log('after afterprint iframes', await g(() => document.querySelectorAll('iframe').length), 'active', await active(page));
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
