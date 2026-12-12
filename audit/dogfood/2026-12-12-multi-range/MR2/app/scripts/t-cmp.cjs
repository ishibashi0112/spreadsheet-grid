// multiRangeSelection を書かない表: 同じ操作で 1.18.0(3782)と候補(3792)を比べる
const L = require('./lib.cjs');
const mac = process.argv[2] === 'mac';
const MOD = mac ? 'Meta' : 'Control';
(async () => {
  const { browser, page, logs } = await L.open({ path: '/cmp', mac });
  await L.waitForGrid(page);
  const out = [];
  const snap = async (label) => {
    const sel = await page.evaluate(() => JSON.stringify(window.__grid.getSelection()));
    const act = await page.evaluate(() => JSON.stringify(window.__grid.getActiveCell()));
    const aria = (await L.selectedCells(page)).length;
    const bar = await L.bar(page);
    const log = await page.evaluate(() => { const l = window.__log ?? []; window.__log = []; return l.join(' | '); });
    const ov = (await L.overlays(page)).map((o) => `${o.cls.replace('ssg-selection-overlay', 'ov')}@${o.x},${o.y},${o.w}x${o.h}`).join(' ');
    const menus = await page.evaluate(() => document.querySelectorAll('[role="menu"]').length);
    const active = await page.evaluate(() => document.activeElement?.className?.split(' ')[0]);
    out.push(`## ${label}\n sel=${sel} act=${act} aria=${aria} menus=${menus} focus=${active}\n bar=${bar}\n log=${log}\n ov=${ov}`);
  };
  await L.clickCell(page, 3, 5); await snap('click D2');
  await L.clickCell(page, 6, 6, { mod: MOD }); await snap(`${MOD}+click E5`);
  await L.dragCells(page, [8, 3], [10, 4], { mod: MOD }); await snap(`${MOD}+drag B7:C9`);
  const rh = await page.locator('[role="row"][aria-rowindex="13"] [role="rowheader"]').first().boundingBox();
  await page.keyboard.down(MOD); await page.mouse.click(rh.x + 10, rh.y + 10); await page.keyboard.up(MOD); await snap(`${MOD}+row header 12`);
  await L.clickHeader(page, 8, { mod: MOD }); await snap(`${MOD}+col header G`);
  await L.clickCell(page, 6, 6, { mod: 'Control' }); await snap('Control+click E5');
  await page.keyboard.press('Escape'); await snap('Escape');
  await L.dragCells(page, [3, 5], [5, 6]); await snap('drag D2:E4');
  await page.keyboard.down('Shift'); await L.clickCell(page, 7, 7); await page.keyboard.up('Shift'); await snap('shift click F6');
  await page.evaluate(() => navigator.clipboard.writeText('S'));
  await page.keyboard.press(`${MOD}+c`); await page.waitForTimeout(300);
  out.push('clip=' + JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())));
  const r0 = await L.snapshotRows(page);
  await page.keyboard.press('Delete'); await page.waitForTimeout(200); await snap('Delete');
  out.push('delete diff: ' + L.diffRows(r0, await L.snapshotRows(page)).join(' / '));
  await page.keyboard.press(`${MOD}+z`); await page.waitForTimeout(200); await snap('undo');
  out.push('undo diff: ' + L.diffRows(r0, await L.snapshotRows(page)).length);
  // 1 つのセルを範囲に貼る
  await L.clickCell(page, 12, 5); await page.keyboard.press(`${MOD}+c`); await page.waitForTimeout(200);
  await L.dragCells(page, [3, 5], [5, 6]);
  const r1 = await L.snapshotRows(page);
  await page.keyboard.press(`${MOD}+v`); await page.waitForTimeout(300); await snap('paste single into D2:E4');
  out.push('paste diff: ' + L.diffRows(r1, await L.snapshotRows(page)).join(' / '));
  // 切り取り
  await L.dragCells(page, [3, 3], [4, 3]);
  await page.keyboard.press(`${MOD}+x`); await page.waitForTimeout(200);
  out.push('cut clip=' + JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())));
  await L.clickCell(page, 20, 3);
  const r2 = await L.snapshotRows(page);
  await page.keyboard.press(`${MOD}+v`); await page.waitForTimeout(300); await snap('paste cut');
  out.push('cut-paste diff: ' + L.diffRows(r2, await L.snapshotRows(page)).join(' / '));
  // 右クリック
  await L.dragCells(page, [3, 5], [5, 6]);
  const cb = await L.cellBox(page, 4, 5);
  await page.mouse.click(cb.x + 10, cb.y + 10, { button: 'right' }); await page.waitForTimeout(200);
  out.push('menu=' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"]')].map((e) => e.textContent + (e.disabled ? '(x)' : '')))));
  await page.keyboard.press('Escape');
  // Ctrl+A / 矢印
  await page.keyboard.press(`${MOD}+a`); await snap('select all');
  await page.keyboard.press('ArrowDown'); await snap('ArrowDown');
  out.push('logs=' + logs.filter((l) => !l.includes('DevTools')).join(' || '));
  console.log(out.join('\n'));
  await browser.close();
})();
