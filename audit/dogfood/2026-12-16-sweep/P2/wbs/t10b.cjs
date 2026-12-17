const { open } = require('./lib-pw.cjs');
const { cell, grid, findRow, filterLogs, visibleKeys } = require('./helpers.cjs');
(async () => {
  const base = process.argv[2] ?? 'http://localhost:3502';
  const { browser, page, logs } = await open(base + '/');
  await page.locator('.ssg-body-row').first().waitFor();
  await page.waitForTimeout(600);
  const focusCell = async (k, c) => { await grid(page, (g, [k, c]) => g.revealRow(k, { columnKey: c }), [k, c]); await page.waitForTimeout(300); await cell(page, k, c).click(); await page.waitForTimeout(100); };
  const editorState = () => page.evaluate(() => { const a = document.activeElement; const ed = document.querySelector('.ssg-cell-editor-input'); return [a?.className?.toString().slice(0, 40), !!ed, ed && ed.value]; });
  const active = () => grid(page, (g) => { const a = g.getActiveCell(); return a && [a.row, a.col, g.getRowKey(a.row)]; });
  const agg = (k) => page.evaluate((k) => document.querySelector(`.ssg-body-row[data-row-key="${k}"] [data-ssg-col-key="estimate"]`)?.textContent, k);
  // a) editing leaf, click parent toggle with mouse
  await focusCell('T0005', 'estimate');
  console.log('a: before', (await findRow(page, 'T0005')).estimate, await agg('T0004'));
  await page.keyboard.type('77');
  await page.waitForTimeout(150);
  console.log('a: editing', await editorState());
  await page.locator('.ssg-body-row[data-row-key="T0004"] .ssg-tree-toggle').first().click();
  await page.waitForTimeout(500);
  console.log('a: after toggle click', (await findRow(page, 'T0005')).estimate, await agg('T0004'), await editorState(), 'T0005 visible', (await visibleKeys(page)).includes('T0005'), 'active', await active());
  // a2) keyboard Alt+Shift+Up on tree column while editing in other cell? -> editing name in T0006 then Alt+Shift+ArrowUp
  await focusCell('T0006', 'name');
  await page.keyboard.press('F2'); await page.keyboard.type(' Z');
  await page.keyboard.press('Alt+Shift+ArrowUp');
  await page.waitForTimeout(400);
  console.log('a2: alt+shift+up while editing', (await findRow(page, 'T0006')).name, await editorState(), 'T0006 visible', (await visibleKeys(page)).includes('T0006'), 'active', await active());
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  // b) editing, then Collapse all button
  await focusCell('T0006', 'estimate');
  await page.keyboard.type('9');
  await page.waitForTimeout(150);
  await page.getByTestId('collapse').click();
  await page.waitForTimeout(500);
  console.log('b: after collapse all', (await findRow(page, 'T0006')).estimate, await editorState(), 'active', await active(), 'page', JSON.stringify(await grid(page, (g) => g.getPageInfo())));
  // b2) handle collapse while editing (programmatic)
  await focusCell('T0007', 'name');
  await page.keyboard.press('F2'); await page.keyboard.type(' X');
  await page.waitForTimeout(100);
  console.log('b2: editing', await editorState());
  await grid(page, (g) => g.setTreeRowOpen('T0004', false));
  await page.waitForTimeout(500);
  console.log('b2: after setTreeRowOpen(T0004,false) while editing', (await findRow(page, 'T0007')).name, await editorState(), 'active', await active(), 'T0007 visible', (await visibleKeys(page)).includes('T0007'));
  await page.screenshot({ path: 'shots/10b-b2.png' });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  console.log('b2: after Enter', (await findRow(page, 'T0007')).name, await editorState(), 'active', await active());
  // g) page change while editing (click Next)
  await grid(page, (g) => g.collapseAllTreeRows()); await grid(page, (g) => g.expandAllTreeRows());
  await page.waitForTimeout(300);
  await focusCell('T0090', 'name');
  await page.keyboard.press('F2'); await page.keyboard.type(' P');
  await page.waitForTimeout(100);
  await page.locator('.ssg-pager-button--next').click();
  await page.waitForTimeout(500);
  console.log('g: page after next', JSON.stringify(await grid(page, (g) => g.getPageInfo())), 'T0090 name', (await findRow(page, 'T0090')).name, await editorState(), 'active', await active());
  // h) column group collapse while editing due
  await focusCell('T0002', 'due');
  await page.keyboard.type('5/5');
  await page.waitForTimeout(200);
  console.log('h: editing', await editorState());
  const chev = page.locator('.ssg-col-group-cell[data-ssg-col-group="schedule"] button').first();
  await chev.click();
  await page.waitForTimeout(500);
  console.log('h: after group collapse', (await findRow(page, 'T0002')).due, await editorState(), 'active', await active(), 'closed', JSON.stringify(await grid(page, (g) => g.getState().closedColumnGroups)));
  await page.screenshot({ path: 'shots/10b-h.png' });
  await chev.click();
  await page.waitForTimeout(300);
  // j) header filter on owner (set) then edit spanned owner of filtered rows
  console.log('changes', JSON.stringify(await grid(page, (g) => { const c = g.getChanges(); return [c.rowCount, c.cellCount]; })));
  console.log(filterLogs(logs).join('\n'));
  await browser.close();
})();
