// 組み合わせごとに、上・真ん中・下・キー操作・scrollToRow で行の位置を照らし合わせる
const { open, checkLayout } = require('./lib.cjs');
const q = process.argv[2] || '';
const shot = process.argv[3];
const raf = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 120)))));
(async () => {
  const { browser, page, consoleMsgs } = await open(q, { reducedMotion: 'reduce' });
  const lines = [];
  const rep = (r, extra = '') => {
    const a = r.active;
    const s = `${r.label}: vis=${r.first}..${r.last} firstTop=${r.firstTop}${a ? ` active=${a.row}${a.partlyHidden ? ' HIDDEN(' + a.partlyHidden + ')' : ''}${a.overlayMismatch ? ' MISMATCH' : ''}` : ''} ${extra}${r.issues.length ? ' ISSUES ' + JSON.stringify(r.issues.slice(0, 5)) : ''}`;
    lines.push(s);
    console.log(s);
  };
  const n = await page.evaluate(() => window.__rh3.getRows().length);
  if (/detail=1/.test(q)) {
    await page.evaluate((n) => { const g = window.__rh3.gridRef.current; for (const k of [1, 3, 4, 10, Math.floor(n / 2), Math.floor(n / 2) + 2, n - 5, n - 1, n]) g.setDetailRowExpanded(k, true); }, n);
    await raf(page);
  }
  rep(await checkLayout(page, 'top', { byKey: true }));
  for (const f of [0.5, 1]) {
    await page.evaluate((f) => { const sc = document.querySelector('.ssg-scroll-container'); sc.scrollTop = f * (sc.scrollHeight - sc.clientHeight); }, f);
    await raf(page);
    rep(await checkLayout(page, `scroll ${f}`, { byKey: true }));
  }
  await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollTop = 0; });
  await raf(page);
  // データのセルを押す(1 つ目のデータ行の 3 番目の欄)
  const cell = page.locator('.ssg-body-row[data-row-key][data-pane="center"]:not([data-ssg-label-row]) .ssg-body-cell[data-ssg-col-key="account"]').first();
  await cell.click();
  await raf(page);
  rep(await checkLayout(page, 'click', { byKey: true }));
  for (const k of ['Control+End', 'Control+Home', 'PageDown', 'PageDown', 'PageDown', 'ArrowDown', 'ArrowDown', 'Control+End', 'PageUp', 'PageUp', 'ArrowUp', 'ArrowUp', 'ArrowUp']) {
    await page.keyboard.press(k);
    await raf(page);
    rep(await checkLayout(page, k, { byKey: true }));
  }
  const viewN = await page.evaluate(() => window.__rh3.gridRef.current.getRowCounts());
  const shown = viewN.shown;
  for (const [t, align] of [[Math.floor(shown / 2), 'start'], [Math.floor(shown / 2), 'end'], [shown - 1, 'start'], [0, 'start']]) {
    await page.evaluate(({ t, align }) => window.__rh3.gridRef.current.scrollToRow(t, { align }), { t, align });
    await raf(page);
    const r = await checkLayout(page, `scrollToRow(${t},${align})`, { byKey: true });
    const row = r.vis.find((v) => v.idx === t);
    rep(r, row ? `target top-hb=${(row.top - r.headerBottom).toFixed(1)} bb-bottom=${(r.bodyBottom - row.bottom).toFixed(1)}` : 'TARGET NOT VISIBLE');
  }
  console.log('rowCounts', JSON.stringify(viewN), 'stats', JSON.stringify(await page.evaluate(() => window.__rh3.stats)));
  if (shot) await page.screenshot({ path: `/tmp/dogfood-rh/RH3/shots/${shot}.png` });
  const errs = consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text));
  console.log('console', JSON.stringify(errs.slice(0, 10)));
  await browser.close();
})();
