const { open } = require('./lib-pw.cjs');
const { cell, findRow, grid, visibleKeys, filterLogs } = require('./helpers.cjs');
(async () => {
  const base = process.argv[2] ?? 'http://localhost:3502';
  const { browser, page, logs } = await open(base + '/');
  await page.locator('.ssg-body-row').first().waitFor();
  await page.waitForTimeout(800);
  // 1. Feature 1.1.1 (row index 2) を開く
  const feat = await page.evaluate(() => window.__rows.find((r) => r.wbs === '1.1.1').id);
  await page.locator(`.ssg-body-row[data-row-key="${feat}"] .ssg-tree-toggle`).click();
  await page.waitForTimeout(300);
  const story = await page.evaluate(() => window.__rows.find((r) => r.wbs === '1.1.1.1').id);
  await page.locator(`.ssg-body-row[data-row-key="${story}"] .ssg-tree-toggle`).click();
  await page.waitForTimeout(300);
  const leaf = await page.evaluate(() => window.__rows.find((r) => r.wbs === '1.1.1.1.1'));
  console.log('leaf', leaf.id, leaf.estimate, 'visible?', (await visibleKeys(page)).includes(leaf.id));
  const aggBefore = await cell(page, story, 'estimate').innerText();
  const featAggBefore = await cell(page, feat, 'estimate').innerText();
  // 2. 見積もりを 50 に
  await cell(page, leaf.id, 'estimate').click();
  await page.keyboard.type('50');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const after = await findRow(page, leaf.id);
  console.log('estimate after', after.estimate, 'story agg', aggBefore, '->', await cell(page, story, 'estimate').innerText(), 'feat agg', featAggBefore, '->', await cell(page, feat, 'estimate').innerText());
  console.log('changes', JSON.stringify(await grid(page, (g) => { const c = g.getChanges(); return { rowCount: c.rowCount, cellCount: c.cellCount, keys: c.rows.map((r) => [r.rowKey, r.columnKeys]) }; })));
  console.log('save btn', await page.getByTestId('save').innerText());
  // unsaved mark
  console.log('unsaved mark', await cell(page, leaf.id, 'estimate').getAttribute('class'));
  // 3. undo
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  console.log('after undo', (await findRow(page, leaf.id)).estimate, 'save btn', await page.getByTestId('save').innerText());
  await page.keyboard.press('Control+y');
  await page.waitForTimeout(300);
  console.log('after redo', (await findRow(page, leaf.id)).estimate, 'save btn', await page.getByTestId('save').innerText());
  // 4. 説明を長くして行の高さが変わるか
  const rowH = async (k) => page.locator(`.ssg-body-row[data-row-key="${k}"]`).first().evaluate((e) => e.getBoundingClientRect().height);
  console.log('leaf row h before', await rowH(leaf.id), 'desc', JSON.stringify(leaf.description).slice(0, 40));
  await cell(page, leaf.id, 'description').dblclick();
  await page.waitForTimeout(200);
  await page.keyboard.press('Control+a');
  await page.keyboard.type('This description is now quite long so that the row should grow taller than the default height of thirty six pixels. More text here to exceed 120 chars.');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  console.log('desc after', (await findRow(page, leaf.id)).description.length, 'row h after', await rowH(leaf.id));
  await page.screenshot({ path: 'shots/03-tree-edit.png' });
  console.log(filterLogs(logs).join('\n---\n'));
  await browser.close();
})();
