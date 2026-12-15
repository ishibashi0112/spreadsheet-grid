const { open, counts, viewIds, logs, clearLog, active } = require('./lib.cjs');
const { rowSel, cmp, ui } = require('./common.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await clearLog(page);
  await page.click('[data-testid=open-adv]');
  await page.waitForTimeout(400);
  await page.selectOption('.ssg-advanced-filter-top select', 'or');
  // + まとまり (中は「すべて」で始まるはず)
  await page.click('.ssg-advanced-filter-add >> nth=0 >> text=+ まとまり');
  await page.waitForTimeout(200);
  const groupJoin = await page.$eval('.ssg-advanced-filter-group select.ssg-advanced-filter-join-select', (s) => s.value);
  console.log('group join default (root=or):', groupJoin);
  await page.selectOption(rowSel(0, 'select.ssg-advanced-filter-column'), 'region');
  await page.click(rowSel(0, '.ssg-advanced-filter-choice >> text=東北'));
  await page.click('.ssg-advanced-filter-add--group >> text=+ 条件');
  await page.selectOption(rowSel(1, 'select.ssg-advanced-filter-column'), 'status');
  await page.click(rowSel(1, '.ssg-advanced-filter-choice >> text=未確定'));
  await page.click('.ssg-advanced-filter-add:not(.ssg-advanced-filter-add--group) >> text=+ 条件');
  await page.selectOption(rowSel(2, 'select.ssg-advanced-filter-column'), 'note');
  await page.selectOption(rowSel(2, 'select.ssg-advanced-filter-operator'), 'notBlank');
  await page.waitForTimeout(300);
  console.log('ui before apply', JSON.stringify(await ui(page)));
  await page.screenshot({ path: '../shots/t3-group-draft.png' });
  await page.click('.ssg-advanced-filter-apply');
  await page.waitForTimeout(500);
  await cmp(page, '(東北 and 未確定) or 備考 notBlank', `(r) => (r.region === '東北' && r.status === '未確定') || r.note.trim() !== ''`);
  console.log('adv', JSON.stringify(await page.evaluate(() => window.__af1.grid().getState().filters.advancedFilter)));
  console.log('filters logs', (await logs(page, 'filters')).length, 'ui', JSON.stringify(await ui(page)));
  // 否定たち
  async function single(colKey, op, setup, name, fn) {
    await page.click('.ssg-advanced-filter-clear');
    await page.click('.ssg-advanced-filter-add:not(.ssg-advanced-filter-add--group) >> nth=0 >> text=+ 条件');
    await page.selectOption(rowSel(0, 'select.ssg-advanced-filter-column'), colKey);
    await page.selectOption(rowSel(0, 'select.ssg-advanced-filter-operator'), op);
    if (setup) await setup();
    await page.waitForTimeout(200);
    await page.click('.ssg-advanced-filter-apply');
    await page.waitForTimeout(400);
    await cmp(page, name, fn);
  }
  const typeIn = (i, text) => async () => { await page.click(rowSel(i, 'input.ssg-advanced-filter-input >> nth=0')); await page.keyboard.type(text, { delay: 10 }); };
  await single('note', 'notContains', typeIn(0, '急ぎ'), '備考 を含まない 急ぎ(空白を残す)', `(r) => !r.note.includes('急ぎ')`);
  await single('product', 'notContains', typeIn(0, 'pc'), '商品名 を含まない pc(大小)', `(r) => !r.product.toLowerCase().includes('pc')`);
  await single('product', 'notEquals', typeIn(0, 'mac mini'), '商品名 に等しくない mac mini', `(r) => r.product.toLowerCase() !== 'mac mini'`);
  await single('region', 'noneOf', async () => { await page.click(rowSel(0, '.ssg-advanced-filter-choice >> text=関東')); await page.click(rowSel(0, '.ssg-advanced-filter-choice >> text=近畿')); }, '地域 のどれでもない 関東 近畿', `(r) => r.region !== '関東' && r.region !== '近畿'`);
  await single('amount', 'notEquals', typeIn(0, '49000'), '金額 に等しくない 49000', `(r) => r.amount !== 49000`);
  await single('amount', 'lessThan', typeIn(0, '１００，０００'), '金額 未満 全角 100,000', `(r) => r.amount < 100000`);
  await single('amount', 'greaterThanOrEqual', typeIn(0, '100,000'), '金額 以上 100,000(境)', `(r) => r.amount >= 100000`);
  await single('amount', 'greaterThan', typeIn(0, '100000'), '金額 より大きい 100000', `(r) => r.amount > 100000`);
  await single('margin', 'lessThanOrEqual', typeIn(0, '10'), '粗利率 以下 10', `(r) => r.margin <= 10`);
  await single('note', 'blank', null, '備考 空白', `(r) => r.note.trim() === ''`);
  await single('qty', 'between', async () => {
    const inputs = page.locator('.ssg-advanced-filter-row >> nth=0 >> input');
    console.log('between inputs', await inputs.count());
    await inputs.nth(0).click(); await page.keyboard.type('10');
    if (await inputs.count() > 1) { await inputs.nth(1).click(); await page.keyboard.type('12'); }
  }, '数量 範囲 10..12', `(r) => r.qty >= 10 && r.qty <= 12`);
  console.log('adv between', JSON.stringify(await page.evaluate(() => window.__af1.grid().getState().filters.advancedFilter)));
  await page.screenshot({ path: '../shots/t3-between.png' });
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
