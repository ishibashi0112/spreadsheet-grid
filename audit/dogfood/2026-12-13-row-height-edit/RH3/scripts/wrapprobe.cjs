const { open } = require('./lib.cjs');
(async () => {
  const { browser, page } = await open(process.argv[2] || 'n=1000', { reducedMotion: 'reduce' });
  const info = await page.evaluate(() => {
    const out = [];
    for (const cell of [...document.querySelectorAll('[data-pane="center"] .ssg-body-cell--wrap')].slice(0, 12)) {
      const v = cell.querySelector('.ssg-cell-value') || cell.firstElementChild;
      const cs = getComputedStyle(cell), vs = v ? getComputedStyle(v) : null;
      const r = cell.getBoundingClientRect(), vr = v?.getBoundingClientRect();
      out.push({ row: cell.closest('.ssg-body-row').getAttribute('data-row-index'), text: cell.textContent.slice(0, 22), len: cell.textContent.length, cellH: r.height, pad: cs.paddingTop + '/' + cs.paddingBottom, valH: vr && vr.height, valTop: vr && (vr.top - r.top), lh: vs && vs.lineHeight, clamp: vs && vs.webkitLineClamp, display: vs && vs.display, maxH: vs && vs.maxHeight, scrollH: v && v.scrollHeight, overflow: vs && vs.overflow, style: v && v.getAttribute('style') });
    }
    return out;
  });
  console.table(info);
  await browser.close();
})();
