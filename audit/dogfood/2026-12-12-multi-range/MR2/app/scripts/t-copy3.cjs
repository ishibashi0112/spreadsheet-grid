const L = require('./lib.cjs');
const clip = (page) => page.evaluate(() => navigator.clipboard.readText());
const setClip = (page, t) => page.evaluate((t) => navigator.clipboard.writeText(t), t);
const notice = (page) => page.evaluate(() => [...document.querySelectorAll('.ssg-grid-notice')].map((e) => e.textContent));
(async () => {
  const { browser, page, logs } = await L.open({ failRate: 0 });
  await L.waitForGrid(page);
  await L.clickHeader(page, 5);
  await L.clickHeader(page, 6, { mod: 'Control' });
  console.log('ranges', JSON.stringify(await L.ranges(page)), 'bar', await L.bar(page));
  await setClip(page, 'SENTINEL');
  let t = Date.now();
  await page.keyboard.press('Control+c');
  await page.waitForFunction(async () => (await navigator.clipboard.readText()) !== 'SENTINEL', null, { timeout: 10000 }).catch(() => {});
  let c = await clip(page);
  console.log('two cols copy', Date.now() - t, 'ms lines', c.split('\n').length, JSON.stringify(c.split('\n').slice(0, 3)), JSON.stringify(c.split('\n').slice(-2)));
  // 列 + 同じ列の範囲のセル(重なる)
  await L.clickHeader(page, 5);
  await L.dragCells(page, [3, 5], [5, 5], { mod: 'Control' });
  await setClip(page, 'SENTINEL');
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(500);
  console.log('col D + D2:D4 (overlap)', JSON.stringify((await clip(page)).slice(0, 40)), JSON.stringify(await notice(page)));
  // 行の範囲 2 つ
  const rowHeader = async (r, mod) => {
    const b = await page.locator(`[role="row"][aria-rowindex="${r}"] [role="rowheader"]`).first().boundingBox();
    if (mod) await page.keyboard.down(mod);
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    if (mod) await page.keyboard.up(mod);
  };
  await rowHeader(5);
  await rowHeader(3, 'Control');
  await setClip(page, 'SENTINEL');
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(500);
  console.log('rows 4 then 2', JSON.stringify(await clip(page)));
  // 行 + その行の列にかかるセル範囲(列がそろう?)
  await rowHeader(5);
  await L.clickCell(page, 8, 3, { mod: 'Control' });
  await setClip(page, 'SENTINEL');
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(500);
  console.log('row 4 + cell B7 ->', JSON.stringify(await clip(page)), JSON.stringify(await notice(page)));
  // 同じ範囲 2 回
  await L.clickCell(page, 3, 5);
  await L.clickCell(page, 3, 5, { mod: 'Control' });
  await setClip(page, 'SENTINEL');
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(500);
  console.log('same cell twice ->', JSON.stringify(await clip(page)), JSON.stringify(await notice(page)));
  // 通知の寿命
  const t0 = Date.now();
  await page.waitForFunction(() => document.querySelectorAll('.ssg-grid-notice').length === 0, null, { timeout: 15000 }).catch(() => {});
  console.log('notice lifetime ~', Date.now() - t0, 'ms', JSON.stringify(await notice(page)));
  console.log('\nlogs:\n' + logs.filter((l) => !l.includes('DevTools') && !l.includes('HMR')).join('\n'));
  await browser.close();
})();
