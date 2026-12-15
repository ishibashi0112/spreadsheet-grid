const { open, waitRows } = require('./lib');
(async () => {
  const { browser, page, logs } = await open('/');
  await waitRows(page);
  await page.getByRole('button', { name: 'Advanced filter' }).click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: '../shots/02-builder-empty.png' });
  const info = await page.evaluate(() => {
    const a = document.activeElement;
    const panel = document.querySelector('[role="dialog"]');
    return { active: a && (a.outerHTML.slice(0, 200)), panel: panel && panel.outerHTML.slice(0, 6000) };
  });
  console.log(info.active);
  console.log(info.panel);
  console.log(logs.join('\n'));
  await browser.close();
})();
