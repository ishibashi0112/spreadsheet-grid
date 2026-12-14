const { open } = require('./lib.cjs');
const P = require('./printlib.cjs');
(async () => {
  const variants = [
    { name: 'span-small', q: 'spanRows', af: { join: 'and', items: [{ columnKey: 'date', filter: { kind: 'dateSet', condition: { mode: 'range', from: '2026-03-01', to: '2026-03-05' }, set: null } }, { columnKey: 'account', filter: { kind: 'set', values: ['交際費'] } }] } },
    { name: 'total-only', q: 'pinnedTotal', af: { join: 'and', items: [{ columnKey: 'date', filter: { kind: 'dateSet', condition: { mode: 'range', from: '2026-03-01', to: '2026-03-01' }, set: null } }] }, noPinned: true },
  ];
  for (const v of variants) {
    const { browser, page, logs } = await open(`fail=0&${v.q}`);
    await P.installPrintSpy(page);
    await page.evaluate((af) => window.__af3.grid.applyState({ filters: { advancedFilter: af } }), v.af);
    await page.waitForTimeout(1500);
    const opts = v.noPinned ? {} : {};
    const r = await page.evaluate(() => window.__af3.grid.print({ title: '取引明細' }));
    await page.waitForTimeout(400);
    const html = await page.evaluate(() => window.__prints.at(-1)?.html);
    console.log(v.name, JSON.stringify(r), await P.htmlToPng(browser, html, `pr-${v.name}`, 3));
    console.log(logs.filter((l) => !l.includes('[vite]') && !l.includes('DevTools')).join('\n'));
    await browser.close();
  }
})();
