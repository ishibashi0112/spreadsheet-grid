const { open, snap, cellBox, clearLog } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open('/', { mobile: true });
  await page.waitForTimeout(600);
  const dtap = async (k, c) => { const b = await cellBox(page, k, c); await page.touchscreen.tap(b.x, b.y); await page.waitForTimeout(80); await page.touchscreen.tap(b.x, b.y); await page.waitForTimeout(400); return b; };
  let b = await dtap(2, 'date');
  console.log('1st dtap', (await snap(page, [])).log, (await snap(page, [])).ae);
  const save = await page.evaluate(() => { const r = document.querySelector('[data-ssg-row-edit-button=save]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.touchscreen.tap(save.x, save.y);
  await page.waitForTimeout(600);
  let s = await snap(page, []);
  console.log('after Save', s.log, s.ae, 'scrollTop', await page.evaluate(() => [document.querySelector('.ssg-scroll-container').scrollTop, scrollY]));
  await page.screenshot({ path: 'e2e/shots/15-a.png' });
  b = await dtap(4, 'date');
  s = await snap(page, []);
  console.log('2nd dtap row4', b, s.log, s.ae, 'active', await page.evaluate(() => document.querySelector('.ssg-bar--bottom').textContent));
  await page.screenshot({ path: 'e2e/shots/15-b.png' });
  // try a 3rd: single tap then later double tap
  b = await cellBox(page, 6, 'date');
  await page.touchscreen.tap(b.x, b.y);
  await page.waitForTimeout(500);
  b = await dtap(6, 'date');
  s = await snap(page, []);
  console.log('tap then dtap row6', s.log, s.ae);
  console.log('CONSOLE\n' + consoleMsgs.filter((m) => !m.includes('DevTools') && !m.includes('HMR')).join('\n'));
  await browser.close();
})();
