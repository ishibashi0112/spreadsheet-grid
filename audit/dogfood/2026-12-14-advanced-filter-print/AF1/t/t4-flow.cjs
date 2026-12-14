const { open, counts, viewIds, logs, clearLog, active } = require('./lib.cjs');
const { rowSel, cmp, ui } = require('./common.cjs');
const addCond = (page) => page.click('.ssg-advanced-filter-add:not(.ssg-advanced-filter-add--group) >> nth=0 >> text=+ 条件');
(async () => {
  const { browser, page, consoleMsgs } = await open();
  const g = (fn, arg) => page.evaluate(fn, arg);
  await page.click('[data-testid=open-adv]');
  await page.waitForTimeout(400);
  // 日付の範囲
  await addCond(page);
  await page.selectOption(rowSel(0, 'select.ssg-advanced-filter-column'), 'date');
  const dateOps = await page.$$eval('.ssg-advanced-filter-row >> nth=0 >> select.ssg-advanced-filter-operator option', (os) => os.map((o) => o.value + ':' + o.textContent));
  console.log('date ops', dateOps.join(', '));
  await page.selectOption(rowSel(0, 'select.ssg-advanced-filter-operator'), 'between');
  const dinputs = page.locator('.ssg-advanced-filter-row >> nth=0 >> input');
  console.log('date inputs', await dinputs.count(), await dinputs.nth(0).getAttribute('type'));
  await dinputs.nth(0).click({ position: { x: 8, y: 8 } }); await page.keyboard.type('03012026');
  await dinputs.nth(1).click({ position: { x: 8, y: 8 } }); await page.keyboard.type('03312026');
  // 金額 以上 49000 の境
  await addCond(page);
  await page.selectOption(rowSel(1, 'select.ssg-advanced-filter-column'), 'amount');
  await page.click(rowSel(1, 'input')); await page.keyboard.type('49000');
  await page.click('.ssg-advanced-filter-apply');
  await page.waitForTimeout(400);
  console.log('adv', JSON.stringify(await g(() => window.__af1.grid().getState().filters.advancedFilter)));
  await cmp(page, '日付 3/1..3/31 かつ 金額>=49000', `(r) => r.date >= '2026-03-01' && r.date <= '2026-03-31' && r.amount >= 49000`);
  await page.selectOption(rowSel(1, 'select.ssg-advanced-filter-operator'), 'greaterThan');
  await page.click('.ssg-advanced-filter-apply'); await page.waitForTimeout(400);
  await cmp(page, '日付 3/1..3/31 かつ 金額>49000', `(r) => r.date >= '2026-03-01' && r.date <= '2026-03-31' && r.amount > 49000`);
  // 日付 以前 / 以降 / 等しくない
  await page.click('.ssg-advanced-filter-clear'); await addCond(page);
  await page.selectOption(rowSel(0, 'select.ssg-advanced-filter-column'), 'date');
  await page.selectOption(rowSel(0, 'select.ssg-advanced-filter-operator'), 'notEquals');
  await page.click(rowSel(0, 'input'), { position: { x: 8, y: 8 } }); await page.keyboard.type('07252026');
  await page.click('.ssg-advanced-filter-apply'); await page.waitForTimeout(400);
  console.log('adv dateNotEq', JSON.stringify(await g(() => window.__af1.grid().getState().filters.advancedFilter)));
  await cmp(page, '日付 等しくない 2026-07-25', `(r) => r.date !== '2026-07-25'`);

  // ---- 下書きを閉じて開き直す
  await clearLog(page);
  await page.click('.ssg-advanced-filter-clear'); await addCond(page);
  await page.selectOption(rowSel(0, 'select.ssg-advanced-filter-column'), 'status');
  await page.click(rowSel(0, '.ssg-advanced-filter-choice >> text=取消'));
  await page.waitForTimeout(200);
  console.log('draft status', (await ui(page)).status, 'shown', (await counts(page)).shown);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  console.log('after Esc panel open?', await page.$('[role=dialog]') !== null, 'shown', (await counts(page)).shown);
  await page.click('[data-testid=open-adv]'); await page.waitForTimeout(400);
  const draftRows = await page.$$eval('.ssg-advanced-filter-row', (rs) => rs.map((r) => r.querySelector('select').value + ' ' + [...r.querySelectorAll('[aria-pressed=true]')].map((b) => b.textContent).join(',')));
  console.log('reopened draft rows', draftRows, (await ui(page)).status);
  // 別のタブへ切り替えて戻る
  await page.click('[role=tab] >> text=列'); await page.waitForTimeout(200);
  await page.click('[role=tab] >> text=フィルター'); await page.waitForTimeout(300);
  console.log('after tab switch', await page.$$eval('.ssg-advanced-filter-row', (rs) => rs.length), (await ui(page)).status);
  console.log('filters logs during draft', (await logs(page, 'filters')).length);
  // 元に戻す
  await page.click('.ssg-advanced-filter-revert'); await page.waitForTimeout(300);
  console.log('after revert rows', await page.$$eval('.ssg-advanced-filter-row', (rs) => rs.map((r) => r.querySelector('select').value)), (await ui(page)).status);

  // ---- applyState で外から変えたら下書きを捨てる
  await addCond(page);
  await page.selectOption(rowSel(1, 'select.ssg-advanced-filter-column'), 'product');
  await page.click(rowSel(1, 'input')); await page.keyboard.type('Mac');
  await g(() => window.__af1.grid().applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'region', filter: { kind: 'set', values: ['九州'] } }] } } }));
  await page.waitForTimeout(400);
  console.log('after external applyState rows', await page.$$eval('.ssg-advanced-filter-row', (rs) => rs.map((r) => r.querySelector('select').value)), (await ui(page)).status);
  await cmp(page, 'applyState 九州', `(r) => r.region === '九州'`);
  console.log('getState after applyState', JSON.stringify(await g(() => window.__af1.grid().getState().filters)));
  // 列フィルターも足す(見出しの欄で 状態)
  await page.keyboard.press('Escape');
  await clearLog(page);
  await g(() => window.__af1.grid().applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'region', filter: { kind: 'set', values: ['九州'] } }] }, columnFilters: { status: { kind: 'select', values: ['確定'] } } } }));
  await page.waitForTimeout(400);
  console.log('applyState both: logs', (await logs(page, 'filters')).length, JSON.stringify(await g(() => window.__af1.grid().getState().filters)));
  await cmp(page, '九州 かつ 列: 確定', `(r) => r.region === '九州' && r.status === '確定'`);
  console.log('ui', JSON.stringify(await ui(page)));
  await page.screenshot({ path: '../shots/t4-both.png' });
  // チップの × (詳細)
  const advChipX = page.locator('.ssg-root [aria-label*="詳細"][aria-label*="外"], .ssg-root button[aria-label*="詳細フィルターを"]');
  console.log('chip buttons', await page.$$eval('.ssg-root button', (bs) => bs.filter((b) => /チップ|フィルター|外す|クリア/.test((b.getAttribute('aria-label') || '') + b.textContent)).map((b) => `${b.textContent}|${b.getAttribute('aria-label')}|${b.className}`)));
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
