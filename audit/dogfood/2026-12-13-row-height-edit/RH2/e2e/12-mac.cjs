const { open, snap, cellBox, cellText, clearLog } = require('./lib.cjs');
const short = (s, k) => JSON.stringify({ ae: s.ae, editing: s.editingRowKey, row: s.rows[k] && { hours: s.rows[k].hours, summary: s.rows[k].summary.slice(0, 50) }, log: s.log });
(async () => {
  const { browser, page, consoleMsgs } = await open('/', { mac: true });
  console.log('platform', await page.evaluate(() => [navigator.platform, navigator.userAgent.slice(0, 60), navigator.userAgentData?.platform]));
  await page.waitForTimeout(400);
  // 1. save an edit then ⌘Z / ⌘⇧Z
  let b = await cellBox(page, 2, 'hours');
  await page.mouse.dblclick(b.x, b.y);
  await page.keyboard.press('Control+A'); // linux chromium input select-all
  await page.keyboard.type('7');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await clearLog(page);
  await page.keyboard.press('Meta+z');
  await page.waitForTimeout(300);
  console.log('⌘Z after save', short(await snap(page, [2]), 2));
  await page.keyboard.press('Meta+Shift+z');
  await page.waitForTimeout(300);
  console.log('⌘⇧Z', short(await snap(page, [2]), 2));
  await clearLog(page);
  // 2. multiline summary: ⌘+Enter inserts newline; Option+Enter too; Enter saves
  b = await cellBox(page, 9, 'summary');
  await page.mouse.dblclick(b.x, b.y);
  await page.waitForTimeout(150);
  await page.keyboard.press('End');
  await page.keyboard.press('Meta+Enter');
  await page.keyboard.type('line2');
  await page.keyboard.press('Alt+Enter');
  await page.keyboard.type('line3');
  await page.waitForTimeout(150);
  console.log('after ⌘Enter / ⌥Enter', JSON.stringify(await page.evaluate(() => document.activeElement.value)), short(await snap(page, [9]), 9));
  await page.keyboard.press('Control+Enter');
  await page.waitForTimeout(150);
  console.log('after Ctrl+Enter (mac)', JSON.stringify(await page.evaluate(() => document.activeElement.value)), short(await snap(page, [9]), 9));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  console.log('Enter saves', short(await snap(page, [9]), 9));
  await clearLog(page);
  // 3. ⌘C on a row range then ⌘V into an editor of another row
  b = await cellBox(page, 5, 'member');
  await page.mouse.click(b.x, b.y);
  const b2 = await cellBox(page, 5, 'status');
  await page.keyboard.down('Shift'); await page.mouse.click(b2.x, b2.y); await page.keyboard.up('Shift');
  await page.keyboard.press('Meta+c');
  await page.waitForTimeout(200);
  console.log('clipboard', JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())));
  b = await cellBox(page, 8, 'member');
  await page.mouse.dblclick(b.x, b.y);
  await page.waitForTimeout(150);
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Meta+v');
  await page.waitForTimeout(300);
  console.log('⌘V into editor', short(await snap(page, [8]), 8), await Promise.all(['member', 'project', 'hours', 'summary', 'status'].map((c) => cellText(page, 8, c))));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  console.log('Esc', short(await snap(page, [8]), 8));
  await clearLog(page);
  // 4. ⌘V on a cell (not editing) in row-edit mode -> paste goes to rows? (not editing so direct write)
  b = await cellBox(page, 8, 'member');
  await page.mouse.click(b.x, b.y);
  await page.keyboard.press('Meta+v');
  await page.waitForTimeout(300);
  console.log('⌘V on a cell (row mode, not editing)', short(await snap(page, [8]), 8));
  // 5. Ctrl+Z on mac (not ⌘)
  await clearLog(page);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  console.log('Ctrl+Z on mac', short(await snap(page, [8]), 8));
  // 6. strip button labels and aria-keyshortcuts
  b = await cellBox(page, 2, 'hours');
  await page.mouse.dblclick(b.x, b.y);
  await page.waitForTimeout(150);
  console.log('strip buttons', await page.evaluate(() => [...document.querySelectorAll('[data-ssg-row-edit-button]')].map((x) => `${x.textContent} aria-keyshortcuts=${x.getAttribute('aria-keyshortcuts')} title=${x.getAttribute('title')}`)));
  await page.screenshot({ path: 'e2e/shots/12-mac.png' });
  console.log('CONSOLE\n' + consoleMsgs.filter((m) => !m.includes('DevTools') && !m.includes('HMR')).join('\n'));
  await browser.close();
})();
