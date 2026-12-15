const { open } = require('./lib.cjs');
(async () => {
  const { browser, page, logs } = await open('fail=0');
  // セルを押してから Alt+↓
  const cell = page.locator('.ssg-body-cell').nth(12);
  await cell.click();
  await page.keyboard.press('Alt+ArrowDown');
  await page.waitForTimeout(400);
  console.log(await page.evaluate(() => [...document.querySelectorAll('[role="menu"] [role^="menuitem"]')].map((e) => e.textContent).join(' | ')));
  await page.screenshot({ path: '/tmp/dogfood-afp/AF3/shots/colmenu.png' });
  await page.keyboard.press('Escape');
  // 上部バーの要約
  console.log(await page.evaluate(() => [...document.querySelectorAll('.ssg-bar--top button, .ssg-bar--top [role="button"]')].map((e) => e.outerHTML.slice(0, 300)).join('\n')));
  await browser.close();
})();
