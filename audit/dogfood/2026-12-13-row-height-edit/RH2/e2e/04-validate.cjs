const { open, snap, cellText, cellBox, clearLog } = require('./lib.cjs');
const out = (label, s) => console.log(`--- ${label}\n`, JSON.stringify({ ...s, rows: Object.fromEntries(Object.entries(s.rows).map(([k, r]) => [k, r && { hours: r.hours, project: r.project, summary: r.summary.slice(0, 30), status: r.status }])) }));
(async () => {
  const { browser, page, consoleMsgs } = await open('/');
  await page.waitForTimeout(500);
  // C: invalid hours -> Enter
  let b = await cellBox(page, 2, 'hours');
  await page.mouse.dblclick(b.x, b.y);
  await page.keyboard.press('Control+A');
  await page.keyboard.type('0');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  out('C1 Enter with hours=0', await snap(page, [2]));
  const tip = await page.evaluate(() => {
    const c = document.querySelector('.ssg-body-cell--row-edit-error');
    return c && { title: c.getAttribute('title'), describedby: c.getAttribute('aria-describedby'), desc: c.getAttribute('aria-describedby') && document.getElementById(c.getAttribute('aria-describedby'))?.textContent };
  });
  console.log('tooltip/aria', tip);
  await page.screenshot({ path: 'e2e/shots/04-C1.png' });
  // type 5 -> error should vanish while typing
  await page.keyboard.press('Control+A');
  await page.keyboard.type('5');
  await page.waitForTimeout(200);
  out('C2 typed 5 (not committed)', await snap(page, [2]));
  // set back to 0 then Tab to summary then click message
  await page.keyboard.press('Control+A');
  await page.keyboard.type('0');
  await page.keyboard.press('Tab');
  await page.waitForTimeout(200);
  out('C3 Tab with 0 after failed check', await snap(page, [2]));
  // click another row while invalid
  await clearLog(page);
  b = await cellBox(page, 8, 'member');
  await page.mouse.click(b.x, b.y);
  await page.waitForTimeout(300);
  out('D1 click other row while invalid', await snap(page, [2, 8]));
  // click outside the grid (Quick note input)
  await page.click('[data-testid=outside-input]');
  await page.waitForTimeout(300);
  out('D2 click outside input while invalid', await snap(page, [2]));
  // Submit day while invalid
  await page.click('[data-testid=submit]');
  await page.waitForTimeout(300);
  out('E1 submit while invalid', await snap(page, [2]));
  console.log('toast', await page.locator('[data-testid=toast]').textContent().catch(() => null));
  // click message in strip
  const msg = page.locator('.ssg-row-edit-strip-messages button, .ssg-row-edit-strip-messages [role=button]').first();
  console.log('messages count', await page.locator('.ssg-row-edit-strip-messages button').count());
  if (await msg.count()) {
    await msg.click();
    await page.waitForTimeout(200);
    out('C4 click message', await snap(page, [2]));
  }
  // fix value; then row-level error: project Vacation hours 6
  await page.keyboard.press('Control+A');
  await page.keyboard.type('6');
  await page.keyboard.press('Shift+Tab');
  await page.waitForTimeout(150);
  out('F0 shift+tab to project', await snap(page, [2]));
  // project select editor: type Vacation
  await page.keyboard.type('Vac');
  await page.waitForTimeout(150);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  out('F1 project Vacation + Enter', await snap(page, [2]));
  await page.screenshot({ path: 'e2e/shots/04-F1.png' });
  // fix hours to 8 and click outside -> saves
  await clearLog(page);
  b = await cellBox(page, 2, 'hours');
  await page.mouse.click(b.x, b.y);
  await page.waitForTimeout(150);
  out('F2 click hours of editing row', await snap(page, [2]));
  await page.keyboard.press('Control+A');
  await page.keyboard.type('8');
  await page.waitForTimeout(150);
  await page.click('[data-testid=outside-input]');
  await page.waitForTimeout(400);
  out('F3 click outside after fix', await snap(page, [2]));
  console.log('CONSOLE\n' + consoleMsgs.filter((m) => !m.includes('DevTools') && !m.includes('HMR')).join('\n'));
  await browser.close();
})();
