const { open, counts, viewIds, logs, clearLog, active } = require('./lib.cjs');
const { rowSel, cmp, ui } = require('./common.cjs');
const ADV = { join: 'or', items: [{ columnKey: 'region', filter: { kind: 'set', values: ['九州'] } }, { columnKey: 'amount', filter: { kind: 'numberSet', condition: { mode: 'comparison', operator: '>=', value: 6000000 }, set: null } }] };
(async () => {
  const { browser, page, consoleMsgs } = await open();
  const g = (fn, arg) => page.evaluate(fn, arg);
  const both = async () => {
    await g((adv) => window.__af1.grid().applyState({ filters: { advancedFilter: adv, columnFilters: { status: { kind: 'select', value: '確定' } } } }), ADV);
    await page.waitForTimeout(400);
  };
  await clearLog(page);
  await both();
  console.log('applyState both: filters logs', (await logs(page, 'filters')).length, 'state logs', (await logs(page, 'state')).length);
  console.log(JSON.stringify(await g(() => window.__af1.grid().getState().filters)));
  await cmp(page, '(九州 or 金額>=6M) and 確定', `(r) => (r.region === '九州' || r.amount >= 6000000) && r.status === '確定'`);
  console.log('ui', JSON.stringify(await ui(page)));
  await page.screenshot({ path: '../shots/t5-both.png' });
  // 1) 詳細チップの ×
  await clearLog(page);
  await page.click('.ssg-filter-chip-clear[aria-label="詳細フィルターを外す"]');
  await page.waitForTimeout(400);
  console.log('after adv chip x:', JSON.stringify(await g(() => window.__af1.grid().getState().filters)), 'logs', (await logs(page, 'filters')).length, 'active', await active(page));
  await cmp(page, '確定 only', `(r) => r.status === '確定'`);
  // 2) チップバーのすべてクリア
  await both(); await clearLog(page);
  await page.click('.ssg-filter-chip-bar-clear-all'); await page.waitForTimeout(400);
  console.log('after chipbar clear all:', JSON.stringify(await g(() => window.__af1.grid().getState().filters)), 'logs', (await logs(page, 'filters')).length, 'active', await active(page), 'shown', (await counts(page)).shown);
  // 3) パネルのすべてクリア
  await both(); await clearLog(page);
  await page.click('[data-testid=open-adv]'); await page.waitForTimeout(400);
  await page.click('.ssg-filter-manage-clear-all'); await page.waitForTimeout(400);
  console.log('after panel clear all:', JSON.stringify(await g(() => window.__af1.grid().getState().filters)), 'logs', (await logs(page, 'filters')).length, 'active', await active(page));
  await cmp(page, 'panel clear -> adv only', `(r) => (r.region === '九州' || r.amount >= 6000000)`);
  // 4) 詳細チップの本体を押す → 組み立ての画面
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.click('.ssg-filter-chip >> text=詳細'); await page.waitForTimeout(500);
  console.log('after chip body click: panel?', (await page.$('.ssg-advanced-filter')) !== null, 'active', await active(page));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  console.log('after esc focus', await active(page));
  // 5) 上部バーの要約を押す
  const summaryBtn = page.locator('.ssg-root [aria-haspopup=dialog]').first();
  console.log('summary text', await summaryBtn.textContent());
  // 6) 下書きを作った状態でチップ × → 下書きは捨てる
  await page.click('[data-testid=open-adv]'); await page.waitForTimeout(400);
  await page.click('.ssg-advanced-filter-add:not(.ssg-advanced-filter-add--group) >> nth=0 >> text=+ 条件');
  await page.selectOption(rowSel(2, 'select.ssg-advanced-filter-column'), 'product');
  await page.click(rowSel(2, 'input')); await page.keyboard.type('Mac');
  console.log('draft status', (await ui(page)).status);
  await page.click('.ssg-filter-chip-clear[aria-label="詳細フィルターを外す"]'); await page.waitForTimeout(400);
  console.log('after chip x with draft: rows', await page.$$eval('.ssg-advanced-filter-row', (rs) => rs.length), (await ui(page)).status, JSON.stringify(await g(() => window.__af1.grid().getState().filters)));
  await page.screenshot({ path: '../shots/t5-after-chipx-draft.png' });
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
