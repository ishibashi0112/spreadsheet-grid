const { open, counts, viewIds, logs, clearLog, active } = require('./lib.cjs');
const { rowSel, cmp, ui } = require('./common.cjs');
async function pickView(page, name) {
  await page.click('[data-testid=views]');
  await page.waitForTimeout(200);
  await page.click(`.mantine-Select-option >> text="${name}"`);
  await page.waitForTimeout(500);
}
async function saveView(page, name) {
  await page.click('[data-testid=view-name]');
  await page.keyboard.type(name, { delay: 10 });
  await page.click('[data-testid=save-view]');
  await page.waitForTimeout(200);
}
(async () => {
  const { browser, context, page, consoleMsgs } = await open();
  const g = (fn, arg) => page.evaluate(fn, arg);
  // 1. 詳細フィルターを組んで保存
  await page.click('[data-testid=open-adv]'); await page.waitForTimeout(400);
  await page.selectOption('.ssg-advanced-filter-top select', 'or');
  await page.click('.ssg-advanced-filter-add >> nth=0 >> text=+ 条件');
  await page.selectOption(rowSel(0, 'select.ssg-advanced-filter-column'), 'region');
  await page.click(rowSel(0, '.ssg-advanced-filter-choice >> text=関東'));
  await page.click('.ssg-advanced-filter-add >> nth=0 >> text=+ 条件');
  await page.selectOption(rowSel(1, 'select.ssg-advanced-filter-column'), 'amount');
  await page.click(rowSel(1, 'input')); await page.keyboard.type('300000');
  await page.click('.ssg-advanced-filter-apply'); await page.waitForTimeout(400);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await saveView(page, '関東か大口');
  // 2. 詳細 + 列フィルター(見出しの欄 商品名 Mac)
  await page.click('[data-ssg-header-filter-key=product] input');
  await page.keyboard.type('Mac'); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  await saveView(page, '両方');
  // 3. 列だけ
  await page.click('.ssg-filter-chip-clear[aria-label="詳細フィルターを外す"]'); await page.waitForTimeout(400);
  await saveView(page, '列だけ');
  console.log('views', await g(() => localStorage.getItem('af1-saved-views')));
  // 4. 切り替え
  await clearLog(page);
  await pickView(page, '関東か大口');
  console.log('→関東か大口 logs', (await logs(page, 'filters')).length, JSON.stringify(await g(() => window.__af1.grid().getState().filters)));
  await cmp(page, 'view 関東か大口', `(r) => r.region === '関東' || r.amount >= 300000`);
  await clearLog(page);
  await pickView(page, '列だけ');
  console.log('→列だけ logs', (await logs(page, 'filters')).length, JSON.stringify(await g(() => window.__af1.grid().getState().filters)));
  await cmp(page, 'view 列だけ (詳細は外れる)', `(r) => r.product.toLowerCase().includes('mac')`);
  await clearLog(page);
  await pickView(page, '両方');
  console.log('→両方 logs', (await logs(page, 'filters')).length);
  await cmp(page, 'view 両方', `(r) => (r.region === '関東' || r.amount >= 300000) && r.product.toLowerCase().includes('mac')`);
  // 5. 下書き中に切り替える
  await page.click('[data-testid=open-adv]'); await page.waitForTimeout(400);
  await page.click(rowSel(0, '.ssg-advanced-filter-choice >> text=九州'));
  console.log('draft status', (await ui(page)).status);
  await pickView(page, '関東か大口');
  console.log('panel still open?', (await page.$('.ssg-advanced-filter')) !== null);
  await page.click('[data-testid=open-adv]'); await page.waitForTimeout(400);
  console.log('after switching, draft choices', await page.$$eval('.ssg-advanced-filter-row >> nth=0', () => 0).catch(() => 'x'), await page.$$eval('[aria-pressed=true]', (bs) => bs.map((b) => b.textContent)), (await ui(page)).status);
  await page.keyboard.press('Escape');
  // 6. 他のスライスだけ → そのまま
  await clearLog(page);
  await g(() => window.__af1.grid().applyState({ sort: [{ columnKey: 'amount', direction: 'desc' }] })); await page.waitForTimeout(400);
  console.log('sort only → adv kept?', !!(await g(() => window.__af1.grid().getState().filters.advancedFilter)), 'filters logs', (await logs(page, 'filters')).length);
  await g(() => window.__af1.grid().applyState({ filters: { globalText: 'Office' } })); await page.waitForTimeout(400);
  console.log('globalText only → adv kept?', !!(await g(() => window.__af1.grid().getState().filters.advancedFilter)));
  await g(() => window.__af1.grid().applyState({ filters: { advancedFilter: null } })); await page.waitForTimeout(400);
  console.log('null → ', JSON.stringify(await g(() => window.__af1.grid().getState().filters)));
  // 7. 自動保存と再読み込み(initialState)
  await pickView(page, '両方');
  const before = await viewIds(page);
  await page.reload();
  await page.waitForFunction(() => window.__af1 && window.__af1.grid() && window.__af1.grid().getRowCounts().total > 0, null, { timeout: 30000 });
  await page.waitForTimeout(500);
  console.log('after reload filters', JSON.stringify(await g(() => window.__af1.grid().getState().filters)));
  const after = await viewIds(page);
  console.log('reload same rows?', before.length, after.length, before.join() === after.join());
  console.log('ui after reload', JSON.stringify(await ui(page)));
  await page.click('[data-testid=open-adv]'); await page.waitForTimeout(400);
  console.log('builder after reload', await page.$$eval('.ssg-advanced-filter-row', (rs) => rs.map((r) => r.querySelector('select').value)), (await ui(page)).status);
  await page.screenshot({ path: '../shots/t6-reload.png' });
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
