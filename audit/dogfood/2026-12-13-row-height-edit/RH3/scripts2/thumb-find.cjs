// 100 万行・行ごとの高さ: スクロールバーのつまみを本物のマウスで端まで引く / 検索の次へ / revealRow
const { open, checkLayout } = require('../scripts/lib.cjs');
const q = process.argv[2] || '';
const fmt = (r) => `vis=${r.first}..${r.last} firstTop=${r.firstTop} active=${r.active ? `row${r.active.row}/aria${r.active.aria}${r.active.partlyHidden ? ' HIDDEN ' + r.active.partlyHidden : ''}` : '-'} issues=${r.issues.length ? JSON.stringify(r.issues.slice(0, 4)) : 0}`;
(async () => {
  const { browser, page, consoleMsgs } = await open(q, { reducedMotion: 'reduce' });
  const sc = await page.evaluate(() => { const s = document.querySelector('.ssg-scroll-container'); const r = s.getBoundingClientRect(); return { x: r.right, y: r.top, w: s.offsetWidth - s.clientWidth, h: r.height, ch: s.clientHeight, sh: s.scrollHeight }; });
  console.log('scrollbar width', sc.w, 'client', sc.ch, 'scrollHeight', sc.sh);
  // つまみ: 上端付近を押して下へ引く
  const x = sc.x - Math.max(4, sc.w / 2);
  if (sc.w > 0) {
    await page.mouse.move(x, sc.y + 25);
    await page.mouse.down();
    for (let i = 1; i <= 20; i++) { await page.mouse.move(x, sc.y + 25 + (sc.h * i) / 20, { steps: 2 }); await page.waitForTimeout(30); }
    await page.mouse.move(x, sc.y + sc.h + 200, { steps: 4 });
    await page.waitForTimeout(200);
    await page.mouse.up();
    await page.waitForTimeout(400);
    console.log('thumb dragged to end:', fmt(await checkLayout(page, 'thumb end')), 'scrollTop', await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTop));
    // 半分まで戻す
    await page.mouse.move(x, sc.y + sc.h - 20); await page.mouse.down();
    await page.mouse.move(x, sc.y + sc.h / 2, { steps: 10 }); await page.mouse.up(); await page.waitForTimeout(400);
    console.log('thumb dragged to middle:', fmt(await checkLayout(page, 'thumb mid')));
  } else console.log('overlay scrollbar (width 0): skip thumb drag');
  // 検索: 3 つの行に印の文字を入れて Ctrl+F → Enter で回る
  const targets = [123456, 777777, 999990];
  await page.evaluate((ts) => window.__rh3.gridRef.current.setCellValues(ts.map((t) => ({ rowKey: t + 1, columnKey: 'memo', value: `しるしXYZ ${t + 1} の行。長い文にして高さを変える。長い文にして高さを変える。長い文にして高さを変える。` }))), targets);
  await page.waitForTimeout(300);
  await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 0, col: 1 }); g.focus(); });
  await page.keyboard.press('Control+f'); await page.waitForTimeout(300);
  await page.keyboard.type('しるしXYZ'); await page.waitForTimeout(1500);
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    const r = await checkLayout(page, 'find');
    const cur = await page.evaluate(() => { const m = document.querySelector('.ssg-find-mark--current') || document.querySelector('mark.ssg-find-mark'); if (!m) return null; const row = m.closest('.ssg-body-row'); const rr = m.getBoundingClientRect(); return { key: row?.getAttribute('data-row-key'), aria: row?.getAttribute('aria-rowindex'), top: rr.top, bottom: rr.bottom }; });
    console.log(`find next #${i}: current=${JSON.stringify(cur)} hb=${r.headerBottom.toFixed(1)} bb=${r.bodyBottom.toFixed(1)}`, fmt(r));
  }
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  // revealRow
  for (const key of [2, 500001, 999999, 1000000, 333333]) {
    await page.evaluate((k) => window.__rh3.gridRef.current.revealRow(k), key);
    await page.waitForTimeout(400);
    const pos = await page.evaluate((k) => { const el = document.querySelector(`.ssg-body-row[data-pane=center][data-row-key="${k}"]`); if (!el) return null; const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, aria: el.getAttribute('aria-rowindex') }; }, key);
    const r = await checkLayout(page, 'reveal');
    console.log(`revealRow(${key}): row=${JSON.stringify(pos)} hb=${r.headerBottom.toFixed(1)} bb=${r.bodyBottom.toFixed(1)}`, fmt(r));
  }
  console.log('console', consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
