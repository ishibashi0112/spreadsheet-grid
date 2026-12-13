const { open, rowRects, checkContiguous } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open('/');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'e2e/shots/01-first.png' });
  const rects = await rowRects(page);
  for (const [pane, list] of Object.entries(rects)) {
    console.log(pane, list.slice(0, 12).map((r) => `${r.i}:${r.h}@${r.top}`).join(' '));
    console.log('  problems', checkContiguous(list));
  }
  const html = await page.evaluate(() => {
    const c = document.querySelector('.ssg-body-row[data-row-index="0"]');
    return c?.outerHTML.slice(0, 1500);
  });
  console.log(html);
  console.log('CONSOLE', consoleMsgs.join('\n'));
  await browser.close();
})();
