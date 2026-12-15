const { open } = require('./lib.cjs');
(async () => {
  const { browser, page, logs } = await open('fail=0');
  await page.getByRole('button', { name: '詳細フィルター' }).click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: '+ 条件' }).click();
  const row = page.locator('[data-ssg-advanced-filter-row]').first();
  for (const col of ['date', 'dept', 'amount', 'staff', 'approved', 'account']) {
    await row.locator('select.ssg-advanced-filter-column').selectOption(col);
    await page.waitForTimeout(400);
    const html = await row.evaluate((el) => el.outerHTML.replace(/<option value="[^"]*">[^<]*<\/option>/g, (m) => m).slice(0, 5000));
    console.log('=== ' + col + '\n' + html.replace(/<select class="ssg-advanced-filter-column"[\s\S]*?<\/select>/, '[colsel]'));
    await page.screenshot({ path: `/tmp/dogfood-afp/AF3/shots/af-col-${col}.png`, clip: { x: 810, y: 150, width: 580, height: 600 } });
  }
  console.log(logs.filter(l=>!l.includes('vite') && !l.includes('DevTools')).join('\n'));
  await browser.close();
})();
