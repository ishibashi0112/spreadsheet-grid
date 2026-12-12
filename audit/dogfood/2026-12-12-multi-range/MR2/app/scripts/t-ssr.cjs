const L = require('./lib.cjs');
(async () => {
  const res = await fetch(L.BASE + '/?sort=onHand.desc');
  const html = await res.text();
  console.log('status', res.status, 'html has grid', html.includes('role="grid"'), 'aria-sort', (html.match(/aria-sort="[a-z]+"/g) || []).slice(0, 3));
  const { browser, page, logs } = await L.open({ path: '/?sort=onHand.desc', failRate: 0 });
  await L.waitForGrid(page);
  const top = await page.evaluate(() => [...document.querySelectorAll('[role="row"][aria-rowindex="2"] [data-ssg-col-key="onHand"], [role="row"][aria-rowindex="3"] [data-ssg-col-key="onHand"]')].map((e) => e.textContent));
  console.log('top onHand', top, 'state sort', JSON.stringify(await page.evaluate(() => window.__grid.getState().sort)));
  // 並べ替えた表で範囲を足して Delete(表示の位置と書き換わる行)
  await L.clickCell(page, 2, 5);
  await L.clickCell(page, 4, 5, { mod: 'Control' });
  const shown = await page.evaluate(() => [2, 4].map((r) => document.querySelector(`[role="row"][aria-rowindex="${r}"]`).getAttribute('data-row-key')));
  const b = await L.snapshotRows(page);
  await page.keyboard.press('Delete');
  await page.waitForTimeout(300);
  console.log('shown keys', shown, 'diff', L.diffRows(b, await L.snapshotRows(page)).join(' / '));
  console.log('ranges after delete in sorted', JSON.stringify(await L.ranges(page)));
  console.log('\nlogs:\n' + logs.filter((l) => !l.includes('DevTools') && !l.includes('HMR')).join('\n'));
  await browser.close();
})();
