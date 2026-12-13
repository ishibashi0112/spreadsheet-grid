const { open } = require('../scripts/lib.cjs');
(async () => {
  const { browser, page } = await open('n=1000', { reducedMotion: 'reduce' });
  const r = await page.evaluate(() => {
    const out = [];
    for (const row of [...document.querySelectorAll('.ssg-body-row[data-pane=center]')].slice(0, 12)) {
      const c = row.querySelector('[data-ssg-col-key=memo]');
      const v = c.querySelector('.ssg-cell-value') || c.firstElementChild || c;
      const cs = getComputedStyle(c), vs = getComputedStyle(v);
      const range = document.createRange(); range.selectNodeContents(v); const rects = [...range.getClientRects()];
      const lines = new Set(rects.map((x) => Math.round(x.top))).size;
      out.push({ h: row.getBoundingClientRect().height, text: v.innerText.slice(0, 18), cellPad: cs.paddingTop + '/' + cs.paddingBottom, lh: vs.lineHeight, fs: vs.fontSize, clamp: vs.webkitLineClamp, valueH: Math.round(v.getBoundingClientRect().height), sh: v.scrollHeight, linesRendered: lines, cls: c.className.replace(/ssg-body-cell /, '').slice(0, 80) });
    }
    return out;
  });
  for (const x of r) console.log(JSON.stringify(x));
  await browser.close();
})();
