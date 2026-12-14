// 画面で表せない条件・狭い画面・ダーク
const L = require('./lib.cjs');
(async () => {
  const { browser, page, logs } = await L.open(`http://127.0.0.1:5815/?fail=0`);
  await page.waitForSelector('.ssg-root', { timeout: 20000 });
  await L.sleep(500);
  const all = await L.rows(page);
  const deep = { join: 'or', items: [
    { columnKey: 'location', filter: { kind: 'set', values: ['研究棟'] } },
    { join: 'and', items: [ { columnKey: 'result', filter: { kind: 'set', values: ['不良'] } }, { join: 'or', items: [ { columnKey: 'measured', filter: { kind: 'number', raw: '<5', parsed: { mode: 'comparison', operator: '<', value: 5 } } }, { columnKey: 'note', filter: { kind: 'text', value: '錆' } } ] } ] },
    { columnKey: 'inspectedAt', filter: { kind: 'dateSet', condition: { mode: 'preset', preset: 'thisMonth' }, set: null } },
  ] };
  await page.evaluate((f) => window.__grid.applyState({ filters: { advancedFilter: f } }), deep);
  await L.sleep(400);
  const pred = (r) => r.location === '研究棟' || (r.result === '不良' && ((r.measured !== null && r.measured < 5) || r.note.includes('錆'))) || r.inspectedAt.startsWith('2026-12');
  const v = await L.viewKeys(page); const e = all.filter(pred).map((r) => r.id);
  console.log('deep.view', v.length, e.length, L.sameSet(v, e));
  console.log('deep.state', JSON.stringify((await L.af(page)).advancedFilter).slice(0, 400));
  await page.evaluate(() => window.__grid.openAdvancedFilter());
  await L.sleep(500);
  console.log('deep.builder', await page.evaluate(() => document.querySelector('.ssg-advanced-filter-items')?.innerText.replace(/\n+/g, ' / ').slice(0, 600)));
  await page.screenshot({ path: '../shots/s5-deep.png' });
  // 足して適用 → 表せない条件は残るか
  await page.click('.ssg-advanced-filter > .ssg-advanced-filter-add >> text=+ 条件');
  const rows = page.locator('[data-ssg-advanced-filter-row]');
  const n = await rows.count();
  await rows.nth(n - 1).locator('.ssg-advanced-filter-column').selectOption('equipName');
  await rows.nth(n - 1).locator('.ssg-advanced-filter-input').fill('クレーン');
  await page.click('.ssg-advanced-filter-apply');
  await L.sleep(400);
  const st = (await L.af(page)).advancedFilter;
  console.log('deep.afterApply', JSON.stringify(st) === JSON.stringify({ ...deep, items: [...deep.items, st.items.at(-1)] }), JSON.stringify(st.items.at(-1)));
  const v2 = await L.viewKeys(page); const e2 = all.filter((r) => pred(r) || r.equipName.includes('クレーン')).map((r) => r.id);
  console.log('deep.view2', v2.length, e2.length, L.sameSet(v2, e2));
  await page.locator('.ssg-toolpanel .ssg-popover-close').click();
  // 狭い画面
  await page.setViewportSize({ width: 420, height: 800 });
  await L.sleep(300);
  await page.evaluate(() => window.__grid.openAdvancedFilter());
  await L.sleep(500);
  console.log('narrow.panel', await page.evaluate(() => { const p = document.querySelector('.ssg-toolpanel').getBoundingClientRect(); return { x: p.x, w: p.width, right: p.right, vw: innerWidth, sw: document.documentElement.scrollWidth }; }));
  await page.screenshot({ path: '../shots/s5-narrow.png' });
  await browser.close();
  // ダーク
  const d = await L.open(`http://127.0.0.1:5815/?fail=0&theme=dark`, { colorScheme: 'dark' });
  await d.page.waitForSelector('.ssg-root', { timeout: 20000 });
  await L.sleep(500);
  await d.page.click('[data-test=sample]');
  await d.page.evaluate(() => window.__grid.openAdvancedFilter());
  await L.sleep(500);
  await d.page.click('.ssg-advanced-filter > .ssg-advanced-filter-add >> text=+ まとまり');
  await d.page.locator('[data-ssg-advanced-filter-row]').nth(2).locator('.ssg-advanced-filter-column').selectOption('measured');
  await d.page.locator('[data-ssg-advanced-filter-row]').nth(2).locator('.ssg-advanced-filter-input').fill('abc');
  await L.sleep(200);
  await d.page.screenshot({ path: '../shots/s5-dark.png' });
  await d.browser.close();
  console.log(logs.join('\n'));
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
