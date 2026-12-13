// 指定の位置で撮る: node shotat.cjs query frac name [scale]
const { open, checkLayout } = require('./lib.cjs');
(async () => {
  const [q, frac, name, scale] = process.argv.slice(2);
  const { browser, page, consoleMsgs } = await open(q, { reducedMotion: 'reduce', scale: Number(scale || 1) });
  await page.evaluate((f) => { const sc = document.querySelector('.ssg-scroll-container'); sc.scrollTop = f * (sc.scrollHeight - sc.clientHeight); }, Number(frac));
  await page.waitForTimeout(500);
  const r = await checkLayout(page, 'at', { byKey: true });
  console.log(r.first, r.last, r.issues);
  const spans = await page.evaluate(() => [...document.querySelectorAll('.ssg-body-cell--spanned')].slice(0, 12).map((c) => { const r = c.getBoundingClientRect(); return `${c.closest('.ssg-body-row').getAttribute('data-row-index')} ${c.getAttribute('data-ssg-row-span')} top=${r.top.toFixed(1)} h=${r.height.toFixed(1)} ${c.textContent}`; }));
  console.log(spans.join('\n'));
  await page.screenshot({ path: `/tmp/dogfood-rh/RH3/shots/${name}.png` });
  console.log(consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
