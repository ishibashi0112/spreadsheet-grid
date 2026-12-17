const { open, cellBox, clickCell, changes } = require('./lib.cjs');
const vals = (page) => page.evaluate(() => {
  const r = window.__app.rows();
  const pick = (id) => { const x = r.find((q) => q.id === id); return { qty: x.qty, unitPrice: x.unitPrice, note: x.note, customer: x.customer }; };
  return { L3: pick('L000003'), L4: pick('L000004') };
});
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await page.evaluate(() => window.__app.setEditMode('cell'));
  await page.waitForTimeout(300);
  await clickCell(page, 'L000003', 'qty');
  await page.keyboard.press('Delete');
  await page.waitForTimeout(300);
  console.log('single qty delete', JSON.stringify(await vals(page)), JSON.stringify(await changes(page)));
  await clickCell(page, 'L000003', 'customer');
  await page.keyboard.press('Delete');
  await page.waitForTimeout(300);
  console.log('single customer delete', JSON.stringify(await vals(page)), JSON.stringify(await changes(page)));
  const notices = await page.evaluate(() => [...document.querySelectorAll('[class*="notice"], [role="status"], [role="alert"]')].map((e) => e.className + ':' + e.textContent).filter(Boolean));
  console.log('notices', JSON.stringify(notices));
  await page.screenshot({ path: '/tmp/dogfood/P1/shots/C4-single.png' });
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
