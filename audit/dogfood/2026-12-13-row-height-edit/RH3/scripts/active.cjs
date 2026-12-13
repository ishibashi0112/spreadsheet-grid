const { open } = require('./lib.cjs');
(async () => {
  const { browser, page } = await open('');
  const cell = page.locator('.ssg-body-row[data-row-index="1"][data-pane="center"] .ssg-body-cell').nth(1);
  await cell.click();
  await page.waitForTimeout(200);
  const info = await page.evaluate(() => {
    const sel = [...document.querySelectorAll('[class*="active"]')].map((e) => e.tagName + '.' + e.className + ' ' + JSON.stringify(e.getBoundingClientRect()));
    return { sel, focus: document.activeElement?.className, fattrs: [...document.activeElement.attributes].map(a=>a.name+'='+a.value.slice(0,80)) };
  });
  console.log(JSON.stringify(info, null, 1));
  await browser.close();
})();
