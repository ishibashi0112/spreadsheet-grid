const { open, active } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await page.click('[data-testid=open-adv]');
  await page.waitForTimeout(800);
  console.log('active', await active(page));
  await page.screenshot({ path: '../shots/t1-builder-empty.png' });
  const html = await page.evaluate(() => { const p = document.querySelector('[role=dialog]'); return p ? p.outerHTML.length + ' ' + p.innerText.slice(0, 800) : 'none'; });
  console.log(html);
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
