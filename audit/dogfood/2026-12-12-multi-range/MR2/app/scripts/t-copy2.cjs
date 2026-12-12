const L = require('./lib.cjs');
const clip = (page) => page.evaluate(() => navigator.clipboard.readText());
const setClip = (page, t) => page.evaluate((t) => navigator.clipboard.writeText(t), t);
const notice = (page) => page.evaluate(() => [...document.querySelectorAll('.ssg-grid-notice')].map((e) => e.textContent));
(async () => {
  const { browser, page, logs } = await L.open({ failRate: 0 });
  await L.waitForGrid(page);
  const header = async (col, mod) => {
    const b = await page.locator(`[role="columnheader"][aria-colindex="${col}"]`).first().boundingBox();
    if (mod) await page.keyboard.down(mod);
    await page.mouse.click(b.x + 20, b.y + b.height / 2);
    if (mod) await page.keyboard.up(mod);
  };
  // 1 列だけ(複数でない)
  await header(5);
  await setClip(page, 'SENTINEL');
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(1500);
  let c = await clip(page);
  console.log('single col copy lines', c.split('\n').length, JSON.stringify(c.slice(0, 30)), 'active', await page.evaluate(() => document.activeElement?.className));
  // 2 列
  await header(6, 'Control');
  console.log('ranges', JSON.stringify(await L.ranges(page)));
  await setClip(page, 'SENTINEL');
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(1500);
  c = await clip(page);
  console.log('two col copy lines', c.split('\n').length, JSON.stringify(c.slice(0, 30)), 'notice', JSON.stringify(await notice(page)));
  // b) D2:D4 + Ctrl F2:F4 を新しい状態から
  await page.keyboard.press('Escape');
  await L.dragCells(page, [3, 5], [5, 5]);
  console.log('after drag', JSON.stringify(await L.ranges(page)));
  await L.dragCells(page, [3, 7], [5, 7], { mod: 'Control' });
  console.log('after ctrl drag', JSON.stringify(await L.ranges(page)), 'bar', await L.bar(page));
  await setClip(page, 'SENTINEL');
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(500);
  console.log('b) ->', JSON.stringify(await clip(page)));
  // b') クリック 1 つずつ
  await L.clickCell(page, 3, 5);
  await L.clickCell(page, 3, 7, { mod: 'Control' });
  console.log('cells', JSON.stringify(await L.ranges(page)));
  await setClip(page, 'SENTINEL');
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(500);
  console.log("b') D2 + F2 ->", JSON.stringify(await clip(page)));
  console.log('\nlogs:\n' + logs.filter((l) => !l.includes('DevTools') && !l.includes('HMR')).join('\n'));
  await browser.close();
})();
