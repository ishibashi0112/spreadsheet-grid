const { open, snap, cellText, cellBox, clearLog, rowRects, checkContiguous } = require('./lib.cjs');
const short = (s) => JSON.stringify({ ae: s.ae, strip: s.strip && { text: s.strip.text, top: s.strip.top, bottom: s.strip.bottom, visible: s.strip.visible }, editing: s.editingRowKey, errs: s.errs, rows: Object.fromEntries(Object.entries(s.rows).map(([k, r]) => [k, r && { hours: r.hours, project: r.project, summary: r.summary.slice(0, 40), status: r.status }])), log: s.log });
(async () => {
  const { browser, context, page, consoleMsgs } = await open('/');
  await page.waitForTimeout(500);
  // G: IME composition in summary, Enter during composition must not save
  let b = await cellBox(page, 4, 'summary');
  await page.mouse.dblclick(b.x, b.y);
  await page.waitForTimeout(200);
  await page.keyboard.press('Control+End');
  const cdp = await context.newCDPSession(page);
  await cdp.send('Input.imeSetComposition', { text: 'さぎょう', selectionStart: 4, selectionEnd: 4 });
  await page.waitForTimeout(100);
  // Enter during composition (keydown with isComposing). Playwright Enter doesn't set isComposing; dispatch via CDP keyEvent while composing
  await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 229 });
  await page.waitForTimeout(150);
  console.log('G1 Enter(229) during composition', short(await snap(page, [4])));
  await cdp.send('Input.insertText', { text: '作業' });
  await page.waitForTimeout(150);
  console.log('G2 after insertText', short(await snap(page, [4])));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  console.log('G3 Enter after commit', short(await snap(page, [4])));
  await clearLog(page);

  // H: Ctrl+Z while editing (outside of field typing)
  b = await cellBox(page, 5, 'hours');
  await page.mouse.dblclick(b.x, b.y);
  await page.keyboard.press('Control+A');
  await page.keyboard.type('4');
  await page.keyboard.press('Tab');
  await page.waitForTimeout(100);
  await page.keyboard.press('Tab'); // status
  await page.waitForTimeout(100);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(250);
  console.log('H1 Ctrl+Z in status editor (row 5 hours draft 4)', short(await snap(page, [5])));
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(250);
  console.log('H2 Ctrl+Z again', short(await snap(page, [5])));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await clearLog(page);

  // I: paste one Excel row into the member editor -> spreads to the right
  b = await cellBox(page, 6, 'member');
  await page.mouse.dblclick(b.x, b.y);
  await page.waitForTimeout(150);
  await page.evaluate(() => navigator.clipboard.writeText('Noah Wilson\tMobile app\t3.5\tPasted summary from Excel\tSubmitted'));
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(300);
  console.log('I1 paste row in editor', short(await snap(page, [6])));
  console.log('   cells', await Promise.all(['member', 'project', 'hours', 'summary', 'status'].map((c) => cellText(page, 6, c))));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  console.log('I2 Enter', short(await snap(page, [6])));
  await clearLog(page);

  // J: height change after save: row 7 short summary -> long
  let r = await rowRects(page);
  console.log('J0 heights 5..10', r.center.filter((x) => x.i >= 5 && x.i <= 10).map((x) => `${x.i}:${x.h}@${x.top}`).join(' '));
  b = await cellBox(page, 7, 'summary');
  await page.mouse.dblclick(b.x, b.y);
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' Then spent the afternoon writing migration scripts and reviewing the deployment checklist with the team, including rollback notes.', { delay: 2 });
  await page.waitForTimeout(100);
  r = await rowRects(page);
  console.log('J1 while drafting', r.center.filter((x) => x.i >= 5 && x.i <= 10).map((x) => `${x.i}:${x.h}@${x.top}`).join(' '));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  r = await rowRects(page);
  console.log('J2 after save', r.center.filter((x) => x.i >= 5 && x.i <= 10).map((x) => `${x.i}:${x.h}@${x.top}`).join(' '), checkContiguous(r.center), checkContiguous(r.left));
  console.log('   log', (await snap(page, [7])).log);
  await page.screenshot({ path: 'e2e/shots/06-J2.png' });
  console.log('CONSOLE\n' + consoleMsgs.filter((m) => !m.includes('DevTools') && !m.includes('HMR')).join('\n'));
  await browser.close();
})();
