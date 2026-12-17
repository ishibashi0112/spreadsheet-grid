const { open } = require('./lib-pw.cjs');
const { cell, findRow, grid, visibleKeys, filterLogs } = require('./helpers.cjs');
(async () => {
  const base = process.argv[2] ?? 'http://localhost:3502';
  const { browser, page, logs } = await open(base + '/');
  await page.locator('.ssg-body-row').first().waitFor();
  await page.waitForTimeout(800);
  const changes = () => grid(page, (g) => { const c = g.getChanges(); return { rowCount: c.rowCount, cellCount: c.cellCount, added: c.addedCount, removed: c.removedCount, keys: c.rows.map((r) => r.rowKey + ':' + r.columnKeys.join('+')), addedKeys: (c.added ?? []).map((a) => a.rowKey), removedKeys: (c.removed ?? []).map((a) => a.rowKey) }; });
  // track モードで 2 つ編集(Phase 行の status と Epic 1.2 の name)
  const epic = await page.evaluate(() => window.__rows.find((r) => r.wbs === '1.2').id);
  await cell(page, epic, 'name').click();
  await page.keyboard.press('F2');
  await page.keyboard.press('End');
  await page.keyboard.type(' (v2)');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  const feat = await page.evaluate(() => window.__rows.find((r) => r.wbs === '1.2.3').id);
  await cell(page, feat, 'estimate').click().catch(() => {});
  await cell(page, feat, 'status').click();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  console.log('track changes', JSON.stringify(await changes()), 'btn', await page.getByTestId('save').innerText());
  // 行を足す(Epic 1.2 の下)
  await cell(page, epic, 'wbs').click();
  await page.getByTestId('add').click();
  await page.waitForTimeout(500);
  console.log('after add', JSON.stringify(await changes()), 'active', JSON.stringify(await grid(page, (g) => [g.getActiveCell(), g.getRowKey(g.getActiveCell()?.row ?? -1)])));
  // diff モードへ
  await page.getByTestId('mode').selectOption('diff');
  await page.waitForTimeout(800);
  console.log('diff changes', JSON.stringify(await changes()), 'btn', await page.getByTestId('save').innerText());
  console.log('bottom bar', (await page.locator('.ssg-bottom-bar, [class*="bottom-bar"]').first().innerText().catch(() => '?')).replace(/\n/g, ' | '));
  await page.screenshot({ path: 'shots/06-diff.png' });
  // changedOnly
  await page.getByTestId('changed-only').check();
  await page.waitForTimeout(800);
  const vk = await visibleKeys(page);
  console.log('changedOnly visible', vk.length, JSON.stringify(await page.evaluate((k) => k.map((id) => window.__rows.find((r) => r.id === id)?.wbs ?? id), vk)));
  await page.screenshot({ path: 'shots/06-changed-only.png' });
  // changedOnly のまま、status を元へ戻す → 行は外れるか
  await grid(page, (g, k) => g.revealRow(k, { columnKey: 'status' }), feat);
  await page.waitForTimeout(400);
  await cell(page, feat, 'status').click();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
  const vk2 = await visibleKeys(page);
  console.log('after revert status', JSON.stringify(await changes()), 'visible', JSON.stringify(await page.evaluate((k) => k.map((id) => window.__rows.find((r) => r.id === id)?.wbs ?? id), vk2)), 'active', JSON.stringify(await grid(page, (g) => [g.getActiveCell(), g.getRowKey(g.getActiveCell()?.row ?? -1)])));
  // changedOnly のまま行を消す(足した行)
  await page.getByTestId('changed-only').uncheck();
  await page.waitForTimeout(500);
  // Feature 1.2.4 を消す(子孫ごと)
  const f124 = await page.evaluate(() => window.__rows.find((r) => r.wbs === '1.2.4').id);
  await grid(page, (g, k) => g.revealRow(k, { columnKey: 'wbs' }), f124);
  await page.waitForTimeout(400);
  await cell(page, f124, 'wbs').click();
  await page.getByTestId('delete').click();
  await page.waitForTimeout(800);
  console.log('after delete', JSON.stringify(await changes()), 'btn', await page.getByTestId('save').innerText());
  const removedRows = await page.locator('.ssg-body-row--removed[data-pane="left"]').count();
  console.log('removed rows shown', removedRows);
  await page.screenshot({ path: 'shots/06-deleted.png' });
  // ▼ で回る
  const navs = [];
  for (let i = 0; i < 4; i++) {
    const ok = await grid(page, (g) => g.goToNextChange());
    await page.waitForTimeout(200);
    navs.push([ok, JSON.stringify(await grid(page, (g) => [g.getActiveCell(), g.getRowKey(g.getActiveCell()?.row ?? -1)]))]);
  }
  console.log('nav', JSON.stringify(navs));
  // track モードへ戻す
  await page.getByTestId('mode').selectOption('track');
  await page.waitForTimeout(800);
  console.log('back to track', JSON.stringify(await changes()), 'btn', await page.getByTestId('save').innerText());
  await page.getByTestId('mode').selectOption('diff');
  await page.waitForTimeout(800);
  // 保存(diff は baseline を替える)
  await page.getByTestId('save').click();
  await page.waitForTimeout(1500);
  console.log('after save', JSON.stringify(await changes()), 'btn', await page.getByTestId('save').innerText(), 'log', await page.getByTestId('log').innerText());
  console.log(filterLogs(logs).join('\n---\n'));
  await browser.close();
})();
