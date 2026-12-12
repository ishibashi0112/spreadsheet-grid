const L = require('./lib.cjs');
const clip = (page) => page.evaluate(() => navigator.clipboard.readText());
const setClip = (page, t) => page.evaluate((t) => navigator.clipboard.writeText(t), t);
const notice = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[role="status"], [role="alert"], [class*="notice"], [class*="toast"], [class*="hint"]')]
      .map((e) => `${e.className}|${e.textContent}`)
      .filter((t) => t.length > 2),
  );
(async () => {
  const { browser, page, logs } = await L.open({ failRate: 0 });
  await L.waitForGrid(page);
  const header = async (col, mod) => {
    const b = await page.locator(`[role="columnheader"][aria-colindex="${col}"]`).first().boundingBox();
    if (mod) await page.keyboard.down(mod);
    await page.mouse.click(b.x + 20, b.y + b.height / 2);
    if (mod) await page.keyboard.up(mod);
  };
  // a) 2 つの列
  await header(5);
  await header(6, 'Control');
  await setClip(page, 'SENTINEL');
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(300);
  let c = await clip(page);
  console.log('a) two cols: lines', c.split('\n').length, 'head', JSON.stringify(c.split('\n').slice(0, 3)));
  // b) 同じ行のセルの範囲
  await L.dragCells(page, [3, 5], [5, 5]);
  await L.dragCells(page, [3, 7], [5, 7], { mod: 'Control' });
  await setClip(page, 'SENTINEL');
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(300);
  console.log('b) D2:D4 + F2:F4 ->', JSON.stringify(await clip(page)));
  // b2) 逆の順に足す(右→左)
  await L.dragCells(page, [3, 7], [5, 7]);
  await L.dragCells(page, [3, 5], [5, 5], { mod: 'Control' });
  await setClip(page, 'SENTINEL');
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(300);
  console.log('b2) F2:F4 then D2:D4 ->', JSON.stringify(await clip(page)));
  // c) つながらない
  await L.dragCells(page, [3, 5], [5, 5]);
  await L.dragCells(page, [9, 6], [11, 6], { mod: 'Control' });
  await setClip(page, 'SENTINEL');
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(200);
  console.log('c) non-joinable clip =', JSON.stringify(await clip(page)), 'notice', JSON.stringify(await notice(page)));
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/copy-notice.png' });
  await page.waitForTimeout(3000);
  console.log('c) notice after 3s', JSON.stringify(await notice(page)));
  // d) 重なる
  await L.dragCells(page, [3, 5], [5, 6]);
  await L.dragCells(page, [4, 6], [6, 7], { mod: 'Control' });
  await setClip(page, 'SENTINEL');
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(200);
  console.log('d) overlap clip =', JSON.stringify(await clip(page)), 'notice', JSON.stringify(await notice(page)));
  // e) 切り取り
  const before = await L.snapshotRows(page);
  await page.keyboard.press('Control+x');
  await page.waitForTimeout(200);
  console.log('e) cut clip =', JSON.stringify(await clip(page)), 'notice', JSON.stringify(await notice(page)));
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/cut-notice.png' });
  // f) 1 つのセルの貼り付け(表の中でコピー)
  await L.clickCell(page, 12, 5); // row 10 onHand = 353
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(200);
  console.log('f) copied single', JSON.stringify(await clip(page)));
  await L.dragCells(page, [3, 5], [5, 5]); // onHand rows1-3
  await L.dragCells(page, [9, 6], [11, 6], { mod: 'Control' }); // reserved rows 7-9
  await L.clickCell(page, 14, 5, { mod: 'Control' }); // discontinued row 12 onHand
  const b1 = await L.snapshotRows(page);
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(400);
  console.log('f) paste diff:\n  ' + L.diffRows(b1, await L.snapshotRows(page)).join('\n  '));
  console.log('f) ranges', JSON.stringify(await L.ranges(page)), 'notice', JSON.stringify(await notice(page)));
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/paste-single.png' });
  // g) 2 つのセルを貼る
  await setClip(page, '1\t2');
  const b2 = await L.snapshotRows(page);
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(300);
  console.log('g) paste 2 cells diff', L.diffRows(b2, await L.snapshotRows(page)).length, 'notice', JSON.stringify(await notice(page)));
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/paste-multi-notice.png' });
  // h) 外から 1 つの値
  await setClip(page, '42');
  const b3 = await L.snapshotRows(page);
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(300);
  console.log('h) paste external single diff:\n  ' + L.diffRows(b3, await L.snapshotRows(page)).join('\n  '));
  console.log('\nlogs:\n' + logs.filter((l) => !l.includes('DevTools') && !l.includes('HMR')).join('\n'));
  await browser.close();
})();
