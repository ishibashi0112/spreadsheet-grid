const L = require('./lib.cjs');
(async () => {
  const tag = process.argv[2];
  const { browser, page } = await L.open({ path: '/cmp', mobile: true, width: 390, height: 700, scale: 2 });
  await L.waitForGrid(page);
  await page.evaluate(() => window.__grid.selectRange({ start: { row: 0, col: 3 }, end: { row: 5, col: 4 } }));
  await page.waitForTimeout(300);
  const info = await page.evaluate(() => {
    const bar = document.querySelector('.ssg-bar--bottom');
    return [...bar.querySelectorAll('*')].filter((e) => e.children.length === 0 && e.textContent.trim()).map((e) => {
      const k = e.getBoundingClientRect();
      // 見えているか(上に重なる要素で判定)
      const top = document.elementFromPoint(k.x + Math.min(3, k.width / 2), k.y + k.height / 2);
      return `${e.textContent.trim()}@${Math.round(k.x)},${Math.round(k.y)} visible=${top === e || e.contains(top)}`;
    });
  });
  console.log(tag, info.join(' | '));
  await page.locator('.ssg-bar--bottom').screenshot({ path: `/tmp/dogfood-mr/MR2/shots/narrowbar-${tag}.png` });
  await browser.close();
})();
