const L = require('./lib.cjs');
(async () => {
  const path = process.argv[2];
  const ranges = JSON.parse(process.argv[3]);
  const { browser, page } = await L.open({ path, failRate: 0 });
  await L.waitForGrid(page);
  const shownKeys = await page.evaluate(() => [...Array(12)].map((_, i) => document.querySelector(`[role="row"][aria-rowindex="${i + 2}"]`)?.getAttribute('data-row-key')));
  await page.evaluate((r) => { window.__grid.selectRanges(r); window.__grid.focus(); }, ranges);
  const got = await L.ranges(page);
  const b = await L.snapshotRows(page);
  await page.keyboard.press(process.argv[4] ?? 'Delete');
  await page.waitForTimeout(400);
  const d = L.diffRows(b, await L.snapshotRows(page));
  console.log(path, 'ranges', got.length, 'display keys 0..11', shownKeys.join(','), '\n  diff', d.join(' / '));
  await browser.close();
})();
