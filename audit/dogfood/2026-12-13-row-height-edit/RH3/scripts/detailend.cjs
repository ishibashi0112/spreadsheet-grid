const { open, checkLayout } = require('./lib.cjs');
(async () => {
  const q = process.argv[2] || 'detail=1';
  const { browser, page, consoleMsgs } = await open(q, { reducedMotion: 'reduce' });
  const n = await page.evaluate(() => window.__rh3.getRows().length);
  await page.evaluate((n) => { const g = window.__rh3.gridRef.current; g.setDetailRowExpanded(n, true); g.setDetailRowExpanded(n - 2, true); }, n);
  await page.waitForTimeout(300);
  await page.evaluate(() => { const sc = document.querySelector('.ssg-scroll-container'); sc.scrollTop = sc.scrollHeight; });
  await page.waitForTimeout(400);
  const r = await checkLayout(page, 'end', { byKey: true });
  console.log(r.issues, r.first, r.last, r.scrollTop, r.scrollHeight);
  const bands = await page.evaluate(() => [...document.querySelectorAll('.ssg-detail-band')].map((b) => { const x = b.getBoundingClientRect(); return `${x.top.toFixed(1)}-${x.bottom.toFixed(1)} ${b.textContent.slice(0, 30)}`; }));
  console.log(bands);
  await page.screenshot({ path: `/tmp/dogfood-rh/RH3/shots/detail-end-${process.argv[3] || 'x'}.png` });
  // ホイールで少し上へ、戻す
  const box = await page.locator('.ssg-scroll-container').boundingBox();
  await page.mouse.move(box.x + 500, box.y + 400);
  await page.mouse.wheel(0, -100);
  await page.waitForTimeout(300);
  await page.mouse.wheel(0, 300);
  await page.waitForTimeout(300);
  const r2 = await checkLayout(page, 'end2', { byKey: true });
  console.log(r2.issues, r2.first, r2.last);
  console.log(consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
