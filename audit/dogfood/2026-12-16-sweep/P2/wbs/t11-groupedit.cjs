const { open } = require('./lib-pw.cjs');
const { cell, grid, findRow, filterLogs } = require('./helpers.cjs');
(async () => {
  const base = process.argv[2] ?? 'http://localhost:3502';
  const { browser, page, logs } = await open(base + '/');
  await page.locator('.ssg-body-row').first().waitFor();
  await page.waitForTimeout(600);
  const focusCell = async (k, c) => { await grid(page, (g, [k, c]) => g.revealRow(k, { columnKey: c }), [k, c]); await page.waitForTimeout(300); await cell(page, k, c).click(); await page.waitForTimeout(100); };
  const chev = page.locator('.ssg-col-group-cell[data-ssg-col-group="schedule"] button').first();
  const ev = await page.evaluate(() => { window.__ev = []; for (const t of ['pointerdown', 'mousedown', 'focusout', 'click']) document.addEventListener(t, (e) => window.__ev.push(t + ':' + (e.target.className?.toString().slice(0, 30) ?? '')), true); return true; });
  for (const [col, text] of [['start', '5/5'], ['due', '5/5'], ['estimate', '33']]) {
    await focusCell('T0002', col);
    const before = (await findRow(page, 'T0002'))[col];
    await page.keyboard.type(text);
    await page.waitForTimeout(200);
    await page.evaluate(() => { window.__ev = []; });
    const ed = await page.evaluate(() => document.activeElement.className);
    await chev.click();
    await page.waitForTimeout(500);
    const after = (await findRow(page, 'T0002'))[col];
    console.log(col, 'editor', ed.slice(0, 50), 'before', before, 'after', after, 'focus', await page.evaluate(() => document.activeElement.className.toString().slice(0, 30)), await page.evaluate(() => window.__ev.join(' ')));
    await chev.click();
    await page.waitForTimeout(400);
  }
  // compare: click a column header cell (not group) while editing due
  await focusCell('T0002', 'due');
  await page.keyboard.type('6/6');
  await page.locator('.ssg-header-cell[data-ssg-col-key="wbs"]').first().click({ position: { x: 20, y: 10 } });
  await page.waitForTimeout(400);
  console.log('header click: due', (await findRow(page, 'T0002')).due);
  // compare: Schedule group name area click (not the button)
  await focusCell('T0002', 'start');
  await page.keyboard.type('7/7');
  await page.locator('.ssg-col-group-cell[data-ssg-col-group="schedule"]').first().click({ position: { x: 10, y: 10 } });
  await page.waitForTimeout(400);
  console.log('group label click: start', (await findRow(page, 'T0002')).start);
  console.log(filterLogs(logs).join('\n'));
  await browser.close();
})();
