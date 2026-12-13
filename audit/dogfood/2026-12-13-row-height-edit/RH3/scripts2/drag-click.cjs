// 100 万行・行ごとの高さ(縮めて写す)で、クリックの当たりと行のドラッグがずれないか
const { open } = require('../scripts/lib.cjs');
const Q = process.argv[2] || 'drag=1&anim=0';
(async () => {
  const { browser, page, consoleMsgs } = await open(Q, { reducedMotion: 'reduce' });
  await page.evaluate(() => window.__rh3.gridRef.current.scrollToRow(600000, { align: 'start' }));
  await page.waitForTimeout(400);
  // クリックの当たり: 見えている行を 6 つ押す(行の上端の近く・下端の近く)
  const rects = await page.evaluate(() => [...document.querySelectorAll('.ssg-body-row[data-pane=center]')].map((r) => { const b = r.getBoundingClientRect(); return { key: r.getAttribute('data-row-key'), idx: Number(r.getAttribute('data-row-index')), top: b.top, bottom: b.bottom }; }).filter((r) => r.top > 200 && r.bottom < 850));
  let bad = 0;
  for (const r of rects.slice(0, 8)) {
    for (const y of [r.top + 2, r.bottom - 2]) {
      const cell = await page.evaluate(({ y }) => { const c = [...document.querySelectorAll('.ssg-header-row [data-ssg-col-key=amount], .ssg-header-cell[data-ssg-col-key=amount]')][0]; const b = c ? c.getBoundingClientRect() : { left: 900, width: 100 }; return b.left + b.width / 2; }, { y });
      await page.mouse.click(cell, y); await page.waitForTimeout(80);
      const a = await page.evaluate(() => window.__rh3.gridRef.current.getActiveCell());
      if (!a || a.row !== r.idx) { bad++; console.log(`click y=${y.toFixed(1)} on key ${r.key} (idx ${r.idx}) -> active ${JSON.stringify(a)}`); }
    }
  }
  console.log(`click hit test: ${rects.slice(0, 8).length * 2} clicks, mismatches ${bad}`);
  // 行のドラッグ: key=600003 を 600007 と 600008 の間へ
  const before = await page.evaluate(() => window.__rh3.getRows().slice(600000, 600010).map((r) => r.id));
  const src = await page.evaluate(() => { const r = document.querySelector('.ssg-body-row[data-pane=left][data-row-key="600003"]'); const h = r.querySelector('[data-ssg-row-drag-handle], .ssg-row-drag-handle, [aria-roledescription], button'); const hb = (h || r).getBoundingClientRect(); return { x: hb.left + hb.width / 2, y: hb.top + hb.height / 2, found: !!h, cls: h ? h.className : '' }; });
  const dst = await page.evaluate(() => { const r = document.querySelector('.ssg-body-row[data-pane=center][data-row-key="600008"]'); const b = r.getBoundingClientRect(); return { y: b.bottom - 3 }; });
  console.log('handle', JSON.stringify(src), 'drop y', dst.y);
  await page.mouse.move(src.x, src.y); await page.mouse.down();
  for (let i = 1; i <= 12; i++) { await page.mouse.move(src.x, src.y + ((dst.y - src.y) * i) / 12); await page.waitForTimeout(40); }
  const guide = await page.evaluate(() => { const g = document.querySelector('.ssg-row-drag-indicator, .ssg-row-drop-indicator, [class*=drop-line], [class*=row-drag-guide]'); return g ? g.className + ' @' + Math.round(g.getBoundingClientRect().top) : 'no guide el'; });
  await page.mouse.up(); await page.waitForTimeout(500);
  const after = await page.evaluate(() => window.__rh3.getRows().slice(600000, 600010).map((r) => r.id));
  console.log('guide', guide);
  console.log('before', before.join(','));
  console.log('after ', after.join(','));
  console.log('log', JSON.stringify(await page.evaluate(() => window.__rh3.log.filter((l) => l.kind === 'onRowsChange').map((l) => l.detail))));
  console.log('console', consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
