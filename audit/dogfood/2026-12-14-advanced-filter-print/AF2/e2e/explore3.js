const { open, waitRows } = require('./lib');
(async () => {
  const { browser, page, logs } = await open('/');
  await waitRows(page);
  await page.getByRole('button', { name: 'Advanced filter' }).click();
  await page.waitForTimeout(500);
  for (const col of ['stage', 'amount', 'closeDate', 'probability', 'region']) {
    await page.getByRole('button', { name: '+ Condition' }).first().click();
    await page.waitForTimeout(200);
    const sel = page.locator('.ssg-advanced-filter-row').last().locator('select.ssg-advanced-filter-column');
    await sel.selectOption(col);
    await page.waitForTimeout(200);
    const html = await page.locator('.ssg-advanced-filter-row').last().evaluate((el) => el.outerHTML);
    console.log('=== ' + col + '\n' + html.slice(0, 2500));
  }
  await page.screenshot({ path: '../shots/04-builder-types.png' });
  console.log(logs.join('\n'));
  await browser.close();
})();
