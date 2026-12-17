const { chromium } = require('playwright');
(async () => {
  const base = process.argv[2] ?? 'http://localhost:3512';
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('HeapProfiler.enable');
  const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(200); await cdp.send('HeapProfiler.collectGarbage'); const h = await cdp.send('Runtime.getHeapUsage'); return +(h.usedSize / 1048576).toFixed(1); };
  const t0 = Date.now();
  await page.goto(base + '/', { waitUntil: 'commit' });
  await page.locator('.ssg-body-row').first().waitFor();
  const tRows = Date.now() - t0;
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1000);
  const nav = await page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; const lcp = performance.getEntriesByType('largest-contentful-paint'); return { domContentLoaded: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd) }; });
  const h0 = await heap();
  const measure = (fn) => page.evaluate(async (src) => { const g = window.__grid; const t = performance.now(); new Function('g', src)(g); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); return +(performance.now() - t).toFixed(1); }, fn);
  const res = {};
  res.expandAll = await measure('g.expandAllTreeRows()');
  res.sortDesc = await measure("g.applyState({ sort: [{ columnKey: 'estimate', direction: 'desc' }] })");
  res.sortClear = await measure('g.applyState({ sort: [] })');
  res.page10 = await measure('g.setPage(10)');
  res.collapseAll = await measure('g.collapseAllTreeRows()');
  res.expandAll2 = await measure('g.expandAllTreeRows()');
  res.setCell = await measure("g.setCellValues([{ rowKey: 'T0005', columnKey: 'estimate', value: 99 }])");
  res.filterHeader = await measure("g.applyState({ filters: { columnFilters: { name: { kind: 'text', value: 'cache' } } } })");
  res.filterClear = await measure('g.applyState({ filters: { columnFilters: {} } })');
  const h1 = await heap();
  for (let i = 0; i < 15; i++) {
    await measure('g.collapseAllTreeRows()'); await measure('g.expandAllTreeRows()');
    await measure(`g.setPage(${i % 20})`);
    await measure(`g.applyState({ sort: [{ columnKey: 'estimate', direction: '${i % 2 ? 'asc' : 'desc'}' }] })`);
  }
  await measure('g.applyState({ sort: [] })'); await measure('g.setPage(0)');
  // scroll through page
  for (let i = 0; i < 20; i++) { await page.mouse.move(700, 500); await page.mouse.wheel(0, 600); await page.waitForTimeout(30); }
  const h2 = await heap();
  console.log(JSON.stringify({ tRows, nav, heapMB: { load: h0, afterOps: h1, after15cycles: h2 }, ms: res }));
  await browser.close();
})();
