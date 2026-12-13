const { open, cellBox } = require('./lib.cjs');
(async () => {
  const { browser, page } = await open('/');
  let b = await cellBox(page, 2, 'hours');
  await page.mouse.dblclick(b.x, b.y);
  await page.keyboard.press('Control+A');
  await page.keyboard.type('0');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  // now error field (hours) is opened again; Tab to summary so hours shows as cell
  await page.keyboard.press('Tab');
  await page.waitForTimeout(200);
  console.log(await page.evaluate(() => document.querySelector('.ssg-body-cell--row-edit-error')?.outerHTML));
  b = await cellBox(page, 2, 'hours');
  await page.mouse.move(b.x, b.y);
  await page.waitForTimeout(900);
  console.log('tooltips', await page.evaluate(() => [...document.querySelectorAll('.ssg-tooltip')].map((t) => t.textContent + ' visible=' + (getComputedStyle(t).visibility))));
  await page.screenshot({ path: 'e2e/shots/05-hover.png' });
  // ids referenced
  console.log(await page.evaluate(() => { const c = document.querySelector('.ssg-body-cell--row-edit-error'); const ids = (c.getAttribute('aria-describedby') || '').split(' ').filter(Boolean); return ids.map((id) => id + '=' + document.getElementById(id)?.textContent); }));
  await browser.close();
})();
