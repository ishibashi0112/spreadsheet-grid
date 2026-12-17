const { open } = require('./lib-pw.cjs');
const { cell, grid, findRow, filterLogs, visibleKeys } = require('./helpers.cjs');
(async () => {
  const base = process.argv[2] ?? 'http://localhost:3502';
  const { browser, page, logs } = await open(base + '/');
  await page.locator('.ssg-body-row').first().waitFor();
  await page.waitForTimeout(600);
  const editorState = () => page.evaluate(() => { const a = document.activeElement; const ed = document.querySelector('.ssg-cell-editor-input, .ssg-cell-editor'); return [a?.className?.toString().slice(0, 40), !!ed, ed && ed.getBoundingClientRect().top | 0]; });
  // a) editing leaf, click parent toggle with mouse
  await grid(page, (g) => g.revealRow('T0005', { columnKey: 'estimate' }));
  await page.waitForTimeout(300);
  const agg = async () => (await page.evaluate(() => [...document.querySelectorAll('.ssg-body-row[data-row-key="T0004"] [data-ssg-col-key="estimate"]')].map((e) => e.textContent)));
  console.log('a: before', (await findRow(page, 'T0005')).estimate, await agg());
  await page.keyboard.type('77');
  await page.waitForTimeout(150);
  console.log('a: editing', await editorState());
  await page.locator('.ssg-body-row[data-row-key="T0004"] .ssg-tree-toggle').first().click();
  await page.waitForTimeout(500);
  console.log('a: after toggle click', (await findRow(page, 'T0005')).estimate, await agg(), await editorState(), 'T0005 visible', (await visibleKeys(page)).includes('T0005'), 'active', await grid(page, (g) => { const a = g.getActiveCell(); return a && [a.row, a.col, g.getRowKey(a.row)]; }));
  // b) editing, then Collapse all button
  await grid(page, (g) => g.revealRow('T0006', { columnKey: 'estimate' }));
  await page.waitForTimeout(300);
  await page.keyboard.type('5');
  await page.waitForTimeout(150);
  await page.getByTestId('collapse').click();
  await page.waitForTimeout(500);
  console.log('b: after collapse all', (await findRow(page, 'T0006')).estimate, await editorState(), 'active', await grid(page, (g) => { const a = g.getActiveCell(); return a && [a.row, a.col, g.getRowKey(a.row)]; }), 'page', await grid(page, (g) => g.getPageInfo()));
  await page.screenshot({ path: 'shots/10-b.png' });
  // b2) handle collapse while editing (external programmatic)
  await grid(page, (g) => g.revealRow('T0007', { columnKey: 'name' }));
  await page.waitForTimeout(300);
  await page.keyboard.press('F2');
  await page.keyboard.type(' X');
  await page.waitForTimeout(100);
  await grid(page, (g) => g.setTreeRowOpen('T0004', false));
  await page.waitForTimeout(500);
  console.log('b2: after setTreeRowOpen while editing', (await findRow(page, 'T0007')).name, await editorState(), 'active', await grid(page, (g) => { const a = g.getActiveCell(); return a && [a.row, a.col, g.getRowKey(a.row)]; }));
  await page.screenshot({ path: 'shots/10-b2.png' });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  // c) sort by owner while tree; spans
  await page.getByTestId('expand').click();
  await page.waitForTimeout(500);
  await grid(page, (g) => g.applyState({ sort: [{ key: 'owner', direction: 'asc' }] }));
  await page.waitForTimeout(500);
  const spans = await page.evaluate(() => Array.from(document.querySelectorAll('.ssg-body-row[data-pane="center"] [data-ssg-col-key="owner"][data-ssg-row-span]')).slice(0, 6).map((c) => [c.closest('.ssg-body-row').getAttribute('data-row-key'), c.getAttribute('data-ssg-row-span'), c.textContent, Math.round(c.getBoundingClientRect().height)]));
  console.log('c: sorted owner spans', JSON.stringify(spans));
  await page.screenshot({ path: 'shots/10-c.png' });
  // e) row heights within span: lengthen description of second row in a span; check span cell height
  const firstSpan = spans[0];
  if (firstSpan) {
    const vk = await visibleKeys(page);
    const i = vk.indexOf(firstSpan[0]);
    const second = vk[i + 1];
    const hBefore = await page.evaluate((k) => { const c = document.querySelector(`.ssg-body-row[data-pane="center"][data-row-key="${k}"] [data-ssg-col-key="owner"]`); return Math.round(c.getBoundingClientRect().height); }, firstSpan[0]);
    await grid(page, (g, k) => g.setCellValues([{ rowKey: k, columnKey: 'description', value: 'A much longer description that definitely needs more than one hundred and twenty characters so the row height grows to seventy-two px.' }]), second);
    await page.waitForTimeout(500);
    const hAfter = await page.evaluate((k) => { const c = document.querySelector(`.ssg-body-row[data-pane="center"][data-row-key="${k}"] [data-ssg-col-key="owner"]`); return c && [c.getAttribute('data-ssg-row-span'), Math.round(c.getBoundingClientRect().height)]; }, firstSpan[0]);
    const rowsH = await page.evaluate((ks) => ks.map((k) => Math.round(document.querySelector(`.ssg-body-row[data-pane="center"][data-row-key="${k}"]`)?.getBoundingClientRect().height ?? -1)), vk.slice(i, i + Number(firstSpan[1])));
    console.log('e: span height', firstSpan[0], second, hBefore, '->', hAfter, 'rows', rowsH);
  }
  // f) edit in a sorted+spanned owner cell
  await grid(page, (g) => g.applyState({ sort: [] }));
  await page.waitForTimeout(300);
  // g) page change while editing
  await grid(page, (g) => g.setPage(0));
  await page.waitForTimeout(300);
  await grid(page, (g) => g.revealRow('T0090', { columnKey: 'name' }));
  await page.waitForTimeout(300);
  await page.keyboard.press('F2'); await page.keyboard.type(' P');
  await page.waitForTimeout(100);
  const pg = await page.evaluate(() => [...document.querySelectorAll('.ssg-pager button')].map((b) => [b.getAttribute('aria-label'), b.textContent]));
  await page.locator('.ssg-pager button[aria-label="Next page"]').click();
  await page.waitForTimeout(500);
  console.log('g: page after next', await grid(page, (g) => g.getPageInfo()), 'T0090 name', (await findRow(page, 'T0090')).name, await editorState(), 'active', await grid(page, (g) => { const a = g.getActiveCell(); return a && [a.row, a.col, g.getRowKey(a.row)]; }));
  // h) column group collapse while editing due
  await grid(page, (g) => g.setPage(0));
  await grid(page, (g) => g.revealRow('T0002', { columnKey: 'due' }));
  await page.waitForTimeout(300);
  await page.keyboard.type('5/5');
  await page.waitForTimeout(200);
  const chev = page.locator('.ssg-col-group-cell[data-ssg-col-group="schedule"] button').first();
  console.log('h: chevron', await chev.count(), await chev.getAttribute('aria-label').catch(() => null));
  await chev.click();
  await page.waitForTimeout(500);
  console.log('h: after group collapse', (await findRow(page, 'T0002')).due, await editorState(), 'active', await grid(page, (g) => { const a = g.getActiveCell(); return a && [a.row, a.col, g.getRowKey(a.row)]; }), 'closed', JSON.stringify(await grid(page, (g) => g.getState().closedColumnGroups)));
  await page.screenshot({ path: 'shots/10-h.png' });
  await chev.click();
  await page.waitForTimeout(300);
  // i) decorations after expand all + sprint switch
  const decos = () => page.evaluate(() => [document.querySelectorAll('.ssg-range-decoration').length, Array.from(document.querySelectorAll('.ssg-range-decoration-label')).map((e) => e.textContent).slice(0, 3)]);
  console.log('i: decos', await decos());
  await page.getByTestId('sprint').selectOption('5');
  await page.waitForTimeout(500);
  console.log('i: decos sprint5', await decos());
  await page.screenshot({ path: 'shots/10-i.png' });
  console.log('changes', JSON.stringify(await grid(page, (g) => { const c = g.getChanges(); return [c.rowCount, c.cellCount, c.rows.map((r) => [g.getRowKey ? r.rowKey ?? '' : '', r.columnKeys ?? r.changedKeys])]; })));
  console.log(filterLogs(logs).join('\n'));
  await browser.close();
})();
