const { open } = require('./lib.cjs');
const hook = require('./printhook.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open({ init: hook });
  const g = (f, a) => page.evaluate(f, a);
  await g(() => { window.__t0 = performance.now(); window.__res = 'pending'; window.__af1.grid().print({ title: '売上明細' }).then((r) => { window.__res = r; }); });
  await page.waitForSelector('dialog.ssg-print-confirm[open]', { timeout: 10000 });
  await g(() => { window.__t1 = performance.now(); });
  await page.click('dialog.ssg-print-confirm[open] >> text=印刷する');
  await page.waitForFunction(() => window.__prints.length > 0, null, { timeout: 60000 });
  console.log('first', await g(() => ({ ms: Math.round(window.__prints[0].t - window.__t1), res: window.__res, iframes: document.querySelectorAll('iframe').length })));
  await g(() => window.__lastPrintWin && window.__lastPrintWin.dispatchEvent(new Event('afterprint')));
  await page.waitForTimeout(500);
  console.log('after afterprint', await g(() => ({ res: window.__res, iframes: document.querySelectorAll('iframe').length })));
  await g(() => { window.__prints.length = 0; window.__res = 'pending'; window.__t2 = performance.now(); window.__af1.grid().print().then((r) => { window.__res = r; }, (e) => { window.__res = 'err ' + e; }); });
  for (let i = 0; i < 10; i++) {
    await page.waitForTimeout(1000);
    const s = await g(() => ({ res: window.__res, n: window.__prints.length, dlg: !!document.querySelector('dialog.ssg-print-confirm[open]'), iframes: document.querySelectorAll('iframe').length, shown: window.__af1.grid().getRowCounts().shown }));
    console.log(i, JSON.stringify(s));
    if (s.n || (s.res && s.res !== 'pending')) break;
  }
  console.log(consoleMsgs);
  await browser.close();
})();
