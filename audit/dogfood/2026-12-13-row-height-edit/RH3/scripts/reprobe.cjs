const { open } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open('rowEdit=1&n=1000', { reducedMotion: 'reduce' });
  await page.focus('[data-testid="save-all"]');
  const ae0 = () => page.evaluate(() => document.activeElement.className);
  const stops = [];
  for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); stops.push(await ae0()); if ((await ae0()).includes('ssg-shell')) break; }
  console.log('tab stops', stops);
  await page.waitForTimeout(200);
  const ae = () => page.evaluate(() => { const a = document.activeElement; return `${a.tagName}.${a.className} role=${a.getAttribute('role')} label=${a.getAttribute('aria-label')} ad=${a.getAttribute('aria-activedescendant')}`; });
  console.log('after Tab:', await ae());
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(200);
  console.log('active:', await page.evaluate(() => JSON.stringify(window.__rh3.gridRef.current.getActiveCell())), await ae());
  await page.keyboard.press('F2');
  await page.waitForTimeout(400);
  console.log('after F2:', await ae());
  const dom = await page.evaluate(() => {
    const strip = document.querySelector('.ssg-row-edit-strip');
    const row = document.querySelector('.ssg-body-row--row-editing');
    return { strip: strip ? strip.outerHTML.slice(0, 1500) : null, stripRect: strip && JSON.stringify(strip.getBoundingClientRect()), rows: [...document.querySelectorAll('.ssg-body-row--row-editing')].map((r) => r.getAttribute('data-pane') + ' ' + JSON.stringify(r.getBoundingClientRect())), editor: document.activeElement.outerHTML.slice(0, 400) };
  });
  console.log(JSON.stringify(dom, null, 1));
  console.log(JSON.stringify(await page.evaluate(() => window.__rh3.log.slice(-5))));
  await page.screenshot({ path: '/tmp/dogfood-rh/RH3/shots/rowedit-f2.png' });
  console.log(consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
