const { open } = require('./lib-pw.cjs');
const { cell, grid, visibleKeys, filterLogs } = require('./helpers.cjs');
(async () => {
  const base = process.argv[2] ?? 'http://localhost:3502';
  const { browser, page, logs } = await open(base + '/');
  await page.locator('.ssg-body-row').first().waitFor();
  await page.waitForTimeout(800);
  const pageInfo = () => grid(page, (g) => g.getPageInfo());
  const pager = () => page.locator('.ssg-pager, [class*="pager"]').first().innerText().catch(() => '?');
  console.log('initial page', JSON.stringify(await pageInfo()), 'counts', JSON.stringify(await grid(page, (g) => g.getRowCounts())));
  // 1. ページ 2 へ
  await grid(page, (g) => g.setPage(1));
  await page.waitForTimeout(300);
  let keys = await visibleKeys(page);
  console.log('page2 first rows', JSON.stringify(keys.slice(0, 3)), JSON.stringify(await pageInfo()));
  // ページ 2 で一番上の行を閉じる / 開く
  const firstOnPage2 = await page.locator('.ssg-body-row[data-pane="left"]').first();
  const p2key = await firstOnPage2.getAttribute('data-row-key');
  const hasToggle = await page.locator(`.ssg-body-row[data-row-key="${p2key}"] .ssg-tree-toggle`).count();
  console.log('page2 top row', p2key, 'toggle', hasToggle);
  // 2. ページ 2 にいるまま「Expand all」
  await page.getByTestId('expand').click();
  await page.waitForTimeout(500);
  console.log('after expand all', JSON.stringify(await pageInfo()), 'first', (await visibleKeys(page)).slice(0, 2));
  // 3. 見出しの欄で Task を絞る(login)
  const nameFilter = page.locator('[data-ssg-header-filter-key="name"] input').first();
  await nameFilter.click();
  await page.keyboard.type('login flow');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  console.log('after filter', JSON.stringify(await pageInfo()), 'counts', JSON.stringify(await grid(page, (g) => g.getRowCounts())));
  const unmatched = await page.locator('.ssg-body-row--tree-unmatched[data-pane="left"]').count();
  console.log('unmatched parents on page', unmatched);
  await page.screenshot({ path: 'shots/05-filter.png' });
  // 4. 並べ替え(見積もり 降順)を applyState で
  const st = await grid(page, (g) => g.getState());
  console.log('state keys', Object.keys(st).join(','), 'sort', JSON.stringify(st.sort));
  await grid(page, (g) => g.applyState({ sort: [{ columnKey: 'estimate', direction: 'desc' }] }));
  await page.waitForTimeout(500);
  keys = await visibleKeys(page);
  const rowsInfo = await page.evaluate((keys) => keys.slice(0, 12).map((k) => { const r = window.__rows.find((x) => x.id === k); return r ? `${r.wbs}:${r.estimate}` : k; }), keys);
  console.log('sorted first', JSON.stringify(rowsInfo), JSON.stringify(await pageInfo()));
  await page.screenshot({ path: 'shots/05-sorted.png' });
  // 5. 絞り込みを外して最後のページへ
  await nameFilter.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  const info = await pageInfo();
  console.log('cleared', JSON.stringify(info));
  await grid(page, (g, n) => g.setPage(n - 1), info.pageCount);
  await page.waitForTimeout(300);
  console.log('last page', JSON.stringify(await pageInfo()), (await visibleKeys(page)).length);
  // 6. Collapse all on last page → page should clamp
  await page.getByTestId('collapse').click();
  await page.waitForTimeout(500);
  console.log('after collapse all', JSON.stringify(await pageInfo()), 'visible', (await visibleKeys(page)).length);
  await page.screenshot({ path: 'shots/05-collapse.png' });
  console.log(filterLogs(logs).join('\n---\n'));
  await browser.close();
})();
