const L = require('./lib.cjs');
(async () => {
  for (let run = 0; run < 2; run++) {
    const { browser, page, logs } = await L.open(`http://127.0.0.1:5815/?fail=0`);
    const reqs = [];
    page.on('request', (r) => { if (/assets\//.test(r.url())) reqs.push(r.url().split('/').pop()); });
    await page.waitForSelector('.ssg-root', { timeout: 20000 });
    await L.sleep(2500);
    const before = reqs.slice();
    await page.evaluate(() => window.__grid.openAdvancedFilter());
    await L.sleep(600);
    const top = page.locator('.ssg-advanced-filter > .ssg-advanced-filter-add');
    await page.locator('.ssg-advanced-filter-join-select').first().selectOption('or');
    await top.locator('text=+ 条件').click();
    await top.locator('text=+ まとまり').click();
    const rows = page.locator('[data-ssg-advanced-filter-row]');
    await rows.nth(0).locator('.ssg-advanced-filter-column').selectOption('note');
    await rows.nth(0).locator('.ssg-advanced-filter-operator').selectOption('notContains');
    await rows.nth(0).locator('.ssg-advanced-filter-input').fill('問題');
    await rows.nth(1).locator('.ssg-advanced-filter-column').selectOption('result');
    await rows.nth(1).locator('.ssg-advanced-filter-choice', { hasText: '不良' }).click();
    await page.locator('.ssg-advanced-filter-add--group button').click();
    await rows.nth(2).locator('.ssg-advanced-filter-column').selectOption('inspectedAt');
    await rows.nth(2).locator('.ssg-advanced-filter-input').fill('2026-10-01');
    const t = await page.evaluate(async () => { const t0 = performance.now(); document.querySelector('.ssg-advanced-filter-apply').click(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return performance.now() - t0; });
    // 印刷の時間(確かめの画面まで / 枠の print まで)
    await page.evaluate(() => window.__grid.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'location', filter: { kind: 'set', values: ['研究棟'] } }, { columnKey: 'measured', filter: { kind: 'number', raw: '>=40', parsed: { mode: 'comparison', operator: '>=', value: 40 } } }] } } }));
    await L.sleep(300);
    const pt = await page.evaluate(async () => { const t0 = performance.now(); const r = await window.__grid.print(); return { ms: performance.now() - t0, r, t: window.__prints.at(-1)?.at - t0 }; });
    console.log(`run ${run}: apply ${t.toFixed(0)}ms view ${(await L.viewKeys(page)).length}, lazy chunks after open: ${reqs.filter((x) => !before.includes(x)).join(',')} | before: ${before.filter((x) => /Advanced/.test(x)).join(',') || '(none)'} | print ${JSON.stringify(pt)}`);
    await browser.close();
  }
})();
