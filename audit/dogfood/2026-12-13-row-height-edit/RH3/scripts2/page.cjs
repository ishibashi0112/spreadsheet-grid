const { open, checkLayout } = require('../scripts/lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open('page=1', { reducedMotion: 'reduce' });
  const info = () => page.evaluate(() => { const g = window.__rh3.gridRef.current; const rows = [...document.querySelectorAll('.ssg-body-row[data-pane=center]')].map((r) => [r.getAttribute('data-row-index'), r.getAttribute('aria-rowindex'), r.getAttribute('data-row-key')]); return { page: g.getPageInfo(), first: rows[0], last: rows[rows.length - 1] }; });
  console.log('start', JSON.stringify(await info()));
  for (const [n, align] of [[500000, 'start'], [999999, 'start'], [150, 'center']]) {
    await page.evaluate(({ n, align }) => window.__rh3.gridRef.current.scrollToRow(n, { align }), { n, align });
    await page.waitForTimeout(600);
    const pos = await page.evaluate((n) => { const el = document.querySelector(`.ssg-body-row[data-pane=center][data-row-key="${n + 1}"]`); if (!el) return 'not rendered'; const r = el.getBoundingClientRect(); return `top ${r.top.toFixed(1)} bottom ${r.bottom.toFixed(1)} aria ${el.getAttribute('aria-rowindex')} h ${r.height}`; }, n);
    const r = await checkLayout(page, 'x', { byKey: true });
    console.log(`scrollToRow(${n}, ${align}):`, JSON.stringify(await info()), '| target', pos, '| hb', r.headerBottom.toFixed(1), 'issues', JSON.stringify(r.issues.slice(0, 3)));
  }
  await page.evaluate(() => window.__rh3.gridRef.current.revealRow(700001)); await page.waitForTimeout(600);
  console.log('revealRow(700001):', JSON.stringify(await info()));
  console.log('heightCalls', await page.evaluate(() => window.__rh3.stats.heightCalls));
  console.log('console', consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
