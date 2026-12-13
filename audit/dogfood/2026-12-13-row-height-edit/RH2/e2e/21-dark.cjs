const { open, clearLog } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open('/', { dsf: 2 });
  await page.click('[data-testid=dark]');
  await page.waitForTimeout(300);
  const hours = page.locator('.ssg-body-row[data-row-key="2"][data-pane="center"] [data-ssg-col-key="hours"]');
  await hours.dblclick();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('0');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'e2e/shots/21-dark-error.png', clip: { x: 0, y: 100, width: 1280, height: 330 } });
  const colors = await page.evaluate(() => {
    const s = document.querySelector('.ssg-row-edit-strip');
    const cs = getComputedStyle(s);
    const btn = s.querySelector('[data-ssg-row-edit-button=save]');
    const bcs = getComputedStyle(btn);
    const err = document.querySelector('.ssg-body-cell--row-edit-error');
    const ecs = err ? getComputedStyle(err) : null;
    const msg = s.querySelector('.ssg-row-edit-strip-messages button');
    return { strip: [cs.backgroundColor, cs.color, cs.borderColor], save: [bcs.backgroundColor, bcs.color], err: ecs && [ecs.backgroundColor, ecs.color, ecs.boxShadow, ecs.outline], msg: msg && getComputedStyle(msg).color, rootBg: getComputedStyle(document.querySelector('.ssg-root')).backgroundColor };
  });
  console.log(JSON.stringify(colors, null, 1));
  await page.keyboard.press('Escape');
  // light mode for comparison
  await page.click('[data-testid=dark]');
  await page.waitForTimeout(300);
  await hours.dblclick();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('0');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'e2e/shots/21-light-error.png', clip: { x: 0, y: 100, width: 1280, height: 330 } });
  console.log('CONSOLE', consoleMsgs.join('\n'));
  await browser.close();
})();
