const { open, waitRows } = require('./lib');
(async () => {
  const { browser, page, logs } = await open('/');
  await waitRows(page);
  await page.getByRole('button', { name: 'Advanced filter' }).click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: '+ Condition' }).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: '+ Group' }).click();
  await page.waitForTimeout(300);
  const html = await page.evaluate(() => document.querySelector('.ssg-advanced-filter-items').outerHTML);
  console.log(html);
  console.log('active:', await page.evaluate(() => document.activeElement.outerHTML.slice(0, 300)));
  await page.screenshot({ path: '../shots/03-builder-rows.png' });
  console.log(logs.join('\n'));
  await browser.close();
})();
