const { open, active } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await page.click('[data-testid=open-adv]');
  await page.waitForTimeout(500);
  await page.keyboard.press('Enter'); // + 条件
  await page.waitForTimeout(300);
  console.log('active after +条件', await active(page));
  const html = await page.evaluate(() => document.querySelector('.ssg-advanced-filter, [class*=advanced-filter]')?.closest('[role=tabpanel]')?.outerHTML);
  console.log(html.replace(/></g, '>\n<').slice(0, 9000));
  await browser.close();
})();
