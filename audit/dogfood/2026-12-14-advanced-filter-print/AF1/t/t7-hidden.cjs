const { open, counts, viewIds, logs, clearLog, active } = require('./lib.cjs');
const { rowSel, cmp, ui } = require('./common.cjs');
const ADV = { join: 'or', items: [{ columnKey: 'region', filter: { kind: 'set', values: ['関東'] } }, { columnKey: 'amount', filter: { kind: 'numberSet', condition: { mode: 'comparison', operator: '>=', value: 300000 }, set: null } }] };
(async () => {
  const { browser, page, consoleMsgs } = await open();
  const g = (fn, arg) => page.evaluate(fn, arg);
  await g((adv) => window.__af1.grid().applyState({ filters: { advancedFilter: adv } }), ADV); await page.waitForTimeout(300);
  // 列を隠す(ツールパネルの「列」タブで)
  await page.click('[data-testid=open-adv]'); await page.waitForTimeout(300);
  await page.click('[role=tab] >> text=列'); await page.waitForTimeout(300);
  const regionToggle = page.locator('.ssg-chooser-toggle:has(.ssg-chooser-label:text-is("地域"))');
  console.log('toggle count', await regionToggle.count());
  await regionToggle.click(); await page.waitForTimeout(400);
  console.log('region visible?', await g(() => window.__af1.grid().getState().columns.find((c) => c.key === 'region')));
  await cmp(page, 'hidden 地域: still applies', `(r) => r.region === '関東' || r.amount >= 300000`);
  await page.click('[role=tab] >> text=フィルター'); await page.waitForTimeout(300);
  console.log('row0 column options', await page.$$eval('.ssg-advanced-filter-row >> nth=0', () => 0).catch(() => ''), await page.$eval('.ssg-advanced-filter-row select.ssg-advanced-filter-column', (s) => [s.value, [...s.options].map((o) => o.value).join(',')]));
  await page.click('.ssg-advanced-filter-add:not(.ssg-advanced-filter-add--group) >> nth=0 >> text=+ 条件');
  const newOpts = await page.$$eval('.ssg-advanced-filter-row', (rs) => [...rs[rs.length - 1].querySelector('select').options].map((o) => o.value).join(','));
  console.log('new row options (region should be absent)', newOpts);
  await page.screenshot({ path: '../shots/t7-hidden.png' });
  // 条件の列を変えて「地域」に戻せる?(隠した列は出ない)
  await page.locator('.ssg-advanced-filter-row').last().locator('.ssg-advanced-filter-remove').click(); await page.waitForTimeout(200);
  await page.keyboard.press('Escape');
  // 列を消す(列定義から外す)
  await clearLog(page);
  await g(() => window.__af1.setColumns((cols) => cols.filter((c) => c.key !== 'amount'))); await page.waitForTimeout(600);
  console.log('after remove amount col: filters', JSON.stringify(await g(() => window.__af1.grid().getState().filters)), 'shown', (await counts(page)).shown, 'filters logs', (await logs(page, 'filters')).length);
  console.log('ui', JSON.stringify(await ui(page)));
  await page.click('[data-testid=open-adv]'); await page.waitForTimeout(400);
  console.log('builder rows', await page.$$eval('.ssg-advanced-filter-row, .ssg-advanced-filter-readonly, [class*=advanced-filter-summary]', (rs) => rs.map((r) => r.className + ':' + r.textContent.slice(0, 60))));
  await page.screenshot({ path: '../shots/t7-removed.png' });
  // applyState で消した列の条件 → 捨てる
  await clearLog(page);
  await g((adv) => window.__af1.grid().applyState({ filters: { advancedFilter: adv } }), ADV); await page.waitForTimeout(300);
  console.log('applyState w/ removed col', JSON.stringify(await g(() => window.__af1.grid().getState().filters)), 'shown', (await counts(page)).shown);
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
