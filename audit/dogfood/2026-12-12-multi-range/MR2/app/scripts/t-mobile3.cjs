const L = require('./lib.cjs');
(async () => {
  const { browser, context, page, logs } = await L.open({ mobile: true, width: 390, height: 844, scale: 1 });
  await L.waitForGrid(page);
  const cdp = await context.newCDPSession(page);
  await page.getByTestId('select-stock').tap();
  await page.waitForTimeout(300);
  console.log('before', JSON.stringify(await L.ranges(page)));
  const b = await L.cellBox(page, 4, 5);
  const x = b.x + 20, y = b.y + b.height / 2;
  console.log('box', JSON.stringify(b));
  const ev = [];
  await page.exposeFunction('__ev', (e) => ev.push(e));
  await page.evaluate(() => ['pointerdown', 'pointerup', 'click', 'contextmenu', 'touchstart'].forEach((t) => document.addEventListener(t, () => window.__ev(t), true)));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(600);
  console.log('ranges during hold', JSON.stringify(await L.ranges(page)));
  await page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    el.dispatchEvent(new PointerEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerType: 'touch' }));
  }, { x, y });
  await page.waitForTimeout(100);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(400);
  console.log('events', ev.join(','));
  const menu = await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"]')].map((e) => e.textContent));
  console.log('android-like long press: menu', JSON.stringify(menu), 'ranges', JSON.stringify(await L.ranges(page)));
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/m-android-longpress.png' });
  if (menu.length) {
    const r0 = await L.snapshotRows(page);
    await page.getByRole('menuitem', { name: /Clear contents/ }).tap();
    await page.waitForTimeout(300);
    console.log('clear diff count', L.diffRows(r0, await L.snapshotRows(page)).length);
  }
  await browser.close();
})();
