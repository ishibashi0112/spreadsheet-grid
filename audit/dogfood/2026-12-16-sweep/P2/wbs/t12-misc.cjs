const { open } = require('./lib-pw.cjs');
const { cell, grid, findRow, filterLogs, visibleKeys } = require('./helpers.cjs');
(async () => {
  const base = process.argv[2] ?? 'http://localhost:3502';
  const { browser, page, logs } = await open(base + '/');
  await page.locator('.ssg-body-row').first().waitFor();
  await page.waitForTimeout(600);
  const focusCell = async (k, c) => { await grid(page, (g, [k, c]) => g.revealRow(k, { columnKey: c }), [k, c]); await page.waitForTimeout(300); await cell(page, k, c).click(); await page.waitForTimeout(100); };
  // 1) sort by estimate desc: siblings ordered by aggregate
  await grid(page, (g) => g.applyState({ sort: [{ key: 'estimate', direction: 'desc' }] }));
  await page.waitForTimeout(500);
  const rowsInfo = await page.evaluate(() => Array.from(document.querySelectorAll('.ssg-body-row[data-pane="center"]')).map((r) => [r.getAttribute('data-row-key'), r.getAttribute('data-ssg-tree-level') ?? r.querySelector('[data-ssg-tree-level]')?.getAttribute('data-ssg-tree-level'), r.querySelector('[data-ssg-col-key="estimate"]')?.textContent, r.getBoundingClientRect().top]).sort((a, b) => a[3] - b[3]).map((x) => x.slice(0, 3)));
  console.log('1 sorted', JSON.stringify(rowsInfo.slice(0, 12)));
  await grid(page, (g) => g.applyState({ sort: [] }));
  await page.waitForTimeout(300);
  // 2) owner header filter popover
  const ownerBtn = page.locator('[data-ssg-header-filter-key="owner"] button').first();
  await ownerBtn.click();
  await page.waitForTimeout(800);
  const pop = await page.evaluate(() => { const p = document.querySelector('.ssg-filter-popover'); return p ? p.innerText.split('\n').slice(0, 14) : null; });
  console.log('2 owner filter popover', JSON.stringify(pop));
  await page.screenshot({ path: 'shots/12-owner-filter.png' });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  // 3) copy spanned owner cell & paste into another owner cell
  await grid(page, (g) => g.collapseAllTreeRows());
  await page.waitForTimeout(200);
  await grid(page, (g) => { g.setTreeRowOpen('T0001', true); g.setTreeRowOpen('T0002', true); });
  await page.waitForTimeout(300);
  await focusCell('T0003', 'owner');
  console.log('3 selection after click spanned', JSON.stringify(await grid(page, (g) => g.getSelectionRanges?.())));
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(200);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  console.log('3 clip', JSON.stringify(clip));
  await focusCell('T0090', 'owner');
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(400);
  console.log('3 after paste T0090', (await findRow(page, 'T0090')).owner, (await findRow(page, 'T0090')).ownerName);
  // 4) undo across collapse
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  console.log('4 after undo', (await findRow(page, 'T0090')).owner);
  // edit leaf then collapse parent then undo
  await focusCell('T0005', 'estimate');
  await page.keyboard.type('40'); await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  await grid(page, (g) => g.setTreeRowOpen('T0003', false));
  await page.waitForTimeout(300);
  const dot = await page.evaluate(() => Array.from(document.querySelectorAll('.ssg-row-header-cell--unsaved')).map((e) => e.closest('.ssg-body-row')?.getAttribute('data-row-key')));
  console.log('4 unsaved dots after collapse', dot);
  await page.locator('.ssg-body-row[data-row-key="T0003"] [data-ssg-col-key="wbs"]').first().click();
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(400);
  console.log('4 after undo leaf estimate', (await findRow(page, 'T0005')).estimate, 'T0005 visible', (await visibleKeys(page)).includes('T0005'), 'active', await grid(page, (g) => { const a = g.getActiveCell(); return a && g.getRowKey(a.row); }));
  // 5) add subtask on page 2: go to page 2, select a row, Add subtask
  await grid(page, (g) => g.expandAllTreeRows());
  await grid(page, (g) => g.setPage(5));
  await page.waitForTimeout(400);
  const k = (await visibleKeys(page))[10];
  await cell(page, k, 'name').click();
  await page.getByTestId('add').click();
  await page.waitForTimeout(600);
  console.log('5 added under', k, 'page', JSON.stringify(await grid(page, (g) => g.getPageInfo())), 'active', await grid(page, (g) => { const a = g.getActiveCell(); return a && [a.row, g.getRowKey(a.row)]; }), 'editorOpen', await page.evaluate(() => !!document.querySelector('.ssg-cell-editor-input')));
  await page.screenshot({ path: 'shots/12-add.png' });
  // 6) diff mode + changedOnly + pagination
  await page.getByTestId('mode').selectOption('diff');
  await page.waitForTimeout(500);
  await page.getByTestId('changed-only').check();
  await page.waitForTimeout(600);
  console.log('6 diff changedOnly page', JSON.stringify(await grid(page, (g) => g.getPageInfo())), 'visible', (await visibleKeys(page)).length, 'counts', JSON.stringify(await grid(page, (g) => g.getRowCounts())));
  const bar = await page.evaluate(() => document.querySelector('.ssg-bar--bottom')?.innerText.replace(/\n/g, ' | '));
  console.log('6 bar', bar);
  await page.screenshot({ path: 'shots/12-diff.png' });
  console.log(filterLogs(logs).join('\n'));
  await browser.close();
})();
