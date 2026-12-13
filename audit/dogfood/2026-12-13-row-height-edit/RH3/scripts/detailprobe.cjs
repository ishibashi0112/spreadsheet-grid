const { open, checkLayout } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open(process.argv[2] || 'detail=1', { reducedMotion: 'reduce' });
  await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setDetailRowExpanded(2, true); g.setDetailRowExpanded(5, true); });
  await page.waitForTimeout(400);
  const info = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('[data-pane="center"] > *, .ssg-detail-row, [class*="detail"]')) {
      const r = el.getBoundingClientRect();
      if (r.top > 900) continue;
      out.push(`${el.tagName}.${el.className.slice(0, 60)} idx=${el.getAttribute('data-row-index')} key=${el.getAttribute('data-row-key')} top=${r.top.toFixed(1)} h=${r.height.toFixed(1)}`);
    }
    return out.slice(0, 40);
  });
  console.log(info.join('\n'));
  const r = await checkLayout(page, 'detail', { byKey: true });
  console.log(r.issues);
  await page.screenshot({ path: '/tmp/dogfood-rh/RH3/shots/detail-top.png' });
  console.log(consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
