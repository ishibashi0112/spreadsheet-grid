const { open } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open({ viewport: { width: 400, height: 760 } });
  await page.evaluate(() => window.__af1.grid().applyState({ filters: { globalText: '', columnFilters: {}, advancedFilter: { join: 'or', items: [{ columnKey: 'region', filter: { kind: 'set', mode: 'include', values: ['関東'] } }, { join: 'and', items: [{ columnKey: 'amount', filter: { kind: 'number', raw: '300000 以上', parsed: { mode: 'comparison', operator: '>=', value: 300000 } } }, { columnKey: 'note', filter: { kind: 'text', value: '急ぎ', mode: 'contains' } }] }] } } }));
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__af1.grid().openAdvancedFilter());
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => { const p = document.querySelector('.ssg-toolpanel'); const b = p && p.getBoundingClientRect(); const sw = document.documentElement.scrollWidth; const over = [...document.querySelectorAll('.ssg-advanced-filter *')].filter((e) => { const x = e.getBoundingClientRect(); return x.width > 0 && (x.right > innerWidth + 1 || x.left < -1); }).map((e) => e.className || e.tagName).slice(0, 8); return { panel: b && [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)], sw, iw: innerWidth, over }; });
  console.log(JSON.stringify(r));
  await page.screenshot({ path: '../shots/t23-narrow.png' });
  console.log(consoleMsgs.filter((m) => !m.includes('[vite]')));
  await browser.close();
})();
