const { open } = require('./lib-pw.cjs');
const { cell, grid, findRow, filterLogs } = require('./helpers.cjs');
(async () => {
  const base = process.argv[2] ?? 'http://localhost:3502';
  const { browser, page, logs } = await open(base + '/');
  await page.locator('.ssg-body-row').first().waitFor();
  await page.waitForTimeout(600);
  const focusCell = async (k, c) => { await grid(page, (g, [k, c]) => g.revealRow(k, { columnKey: c }), [k, c]); await page.waitForTimeout(300); await cell(page, k, c).click(); await page.waitForTimeout(100); };
  const chev = page.locator('.ssg-col-group-cell[data-ssg-col-group="schedule"] button').first();
  for (const [k, col, text] of [['T0005', 'estimate', '33'], ['T0005', 'name', 'Renamed'], ['T0005', 'start', '8/8']]) {
    await focusCell(k, col);
    const before = (await findRow(page, k))[col];
    await page.keyboard.type(text);
    await page.waitForTimeout(200);
    const ed = await page.evaluate(() => document.activeElement.className);
    await chev.click();
    await page.waitForTimeout(500);
    const after = (await findRow(page, k))[col];
    console.log(col, 'editor', ed.slice(0, 30), 'before', before, 'after', after, 'editorOpen', await page.evaluate(() => !!document.querySelector('.ssg-cell-editor-input')), 'closed', JSON.stringify(await grid(page, (g) => g.getState().closedColumnGroups)));
    await page.keyboard.press('Escape');
    if ((await grid(page, (g) => g.getState().closedColumnGroups?.length)) > 0) await chev.click();
    await page.waitForTimeout(400);
  }
  console.log(filterLogs(logs).join('\n'));
  await browser.close();
})();
