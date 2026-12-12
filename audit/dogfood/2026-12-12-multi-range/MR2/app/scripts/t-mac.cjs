const L = require('./lib.cjs');
const clip = (page) => page.evaluate(() => navigator.clipboard.readText());
const setClip = (page, t) => page.evaluate((t) => navigator.clipboard.writeText(t), t);
const menuOpen = (page) => page.evaluate(() => document.querySelectorAll('[role="menu"]').length);
(async () => {
  const { browser, page, logs } = await L.open({ mac: true, failRate: 0 });
  await L.waitForGrid(page);
  console.log('platform', await page.evaluate(() => [navigator.platform, navigator.userAgentData?.platform, navigator.userAgent.slice(0, 40)]));
  // ⌘+クリック
  await L.clickCell(page, 3, 5);
  await L.clickCell(page, 3, 7, { mod: 'Meta' });
  console.log('cmd+click ranges', JSON.stringify(await L.ranges(page)), 'bar', await L.bar(page));
  // ⌘+ドラッグ
  await L.dragCells(page, [6, 5], [8, 5], { mod: 'Meta' });
  console.log('cmd+drag ranges', JSON.stringify(await L.ranges(page)));
  // ⌘+行番号
  const b = await page.locator('[role="row"][aria-rowindex="12"] [role="rowheader"]').first().boundingBox();
  await page.keyboard.down('Meta');
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await page.keyboard.up('Meta');
  console.log('cmd+row header ranges', JSON.stringify(await L.ranges(page)));
  // ⌘+列見出し
  await L.clickHeader(page, 8, { mod: 'Meta' });
  console.log('cmd+col header ranges n=', (await L.ranges(page)).length, 'bar', await L.bar(page));
  // Ctrl+クリック(Mac では右クリック扱い)
  const before = JSON.stringify(await L.ranges(page));
  await L.clickCell(page, 15, 3, { mod: 'Control' });
  await page.waitForTimeout(200);
  const after = JSON.stringify(await L.ranges(page));
  console.log('ctrl+click on mac: ranges unchanged?', before === after, 'menus', await menuOpen(page), after.slice(0, 200));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  // 本物の Mac に近いイベント: mousedown(ctrl)→ contextmenu
  await page.evaluate(() => window.__grid.selectRanges([
    { type: 'cell', range: { start: { row: 1, col: 3 }, end: { row: 3, col: 3 } } },
    { type: 'cell', range: { start: { row: 1, col: 5 }, end: { row: 3, col: 5 } } },
  ]));
  const cb = await L.cellBox(page, 15, 3);
  await page.keyboard.down('Control');
  await page.mouse.move(cb.x + 10, cb.y + 10);
  await page.mouse.down();
  await page.mouse.up();
  // real mac: contextmenu event fires as well
  await page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y, ctrlKey: true, button: 0 }));
  }, { x: cb.x + 10, y: cb.y + 10 });
  await page.keyboard.up('Control');
  await page.waitForTimeout(300);
  console.log('mac ctrl+click w/ contextmenu: ranges', JSON.stringify(await L.ranges(page)), 'menus', await menuOpen(page));
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/mac-ctrlclick-menu.png' });
  const items = await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"]')].map((e) => e.textContent));
  console.log('menu items', JSON.stringify(items));
  await page.keyboard.press('Escape');
  // ⌘+C(つながる 2 つの範囲)
  await page.evaluate(() => window.__grid.focus());
  await setClip(page, 'SENTINEL');
  await page.keyboard.press('Meta+c');
  await page.waitForTimeout(300);
  console.log('cmd+c ->', JSON.stringify(await clip(page)));
  // ⌘+X → 案内
  await page.keyboard.press('Meta+x');
  await page.waitForTimeout(200);
  console.log('cmd+x notice', await page.evaluate(() => document.querySelector('.ssg-grid-notice')?.textContent));
  // Ctrl+C on mac (should do nothing?)
  await setClip(page, 'SENTINEL');
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(200);
  console.log('ctrl+c on mac ->', JSON.stringify(await clip(page)));
  // ⌘+Delete? Delete key
  const r0 = await L.snapshotRows(page);
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(200);
  console.log('Backspace diff', L.diffRows(r0, await L.snapshotRows(page)).length, 'active', await page.evaluate(() => document.activeElement?.className));
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__grid.selectRanges([
    { type: 'cell', range: { start: { row: 1, col: 3 }, end: { row: 3, col: 3 } } },
    { type: 'cell', range: { start: { row: 1, col: 5 }, end: { row: 3, col: 5 } } },
  ]));
  await page.evaluate(() => window.__grid.focus());
  const r1 = await L.snapshotRows(page);
  await page.keyboard.press('Delete');
  await page.waitForTimeout(200);
  console.log('Delete diff', L.diffRows(r1, await L.snapshotRows(page)).join(' / '));
  await page.keyboard.press('Meta+z');
  await page.waitForTimeout(200);
  console.log('cmd+z diff', L.diffRows(r1, await L.snapshotRows(page)).length, 'ranges', (await L.ranges(page)).length);
  await page.keyboard.press('Meta+Shift+z');
  await page.waitForTimeout(200);
  console.log('cmd+shift+z diff', L.diffRows(r1, await L.snapshotRows(page)).length);
  console.log('\nlogs:\n' + logs.filter((l) => !l.includes('DevTools') && !l.includes('HMR')).join('\n'));
  await browser.close();
})();
