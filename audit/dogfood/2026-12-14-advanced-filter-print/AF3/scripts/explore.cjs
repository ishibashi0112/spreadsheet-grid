const { open } = require('./lib.cjs');
(async () => {
  const { browser, page, logs } = await open('fail=0');
  await page.getByRole('button', { name: '詳細フィルター' }).click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: '/tmp/dogfood-afp/AF3/shots/af-open.png' });
  const info = await page.evaluate(() => {
    const a = document.activeElement;
    const dlg = document.querySelector('[role="dialog"]');
    return { active: a && (a.outerHTML.slice(0, 200)), dialog: dlg ? dlg.outerHTML.slice(0, 6000) : null };
  });
  console.log(JSON.stringify(info, null, 1));
  console.log(logs.join('\n'));
  await browser.close();
})();
