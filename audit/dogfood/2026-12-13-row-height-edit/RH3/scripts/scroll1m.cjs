// 100 万行(行ごとの高さ)の上から下まで。行の矩形・隙間・重なり・aria-rowindex・アクティブセル
const { open, checkLayout } = require('./lib.cjs');
const q = process.argv[2] || '';
const out = [];
const report = (r) => {
  const line = `${r.label}: st=${Math.round(r.scrollTop)} vis=${r.first}..${r.last} firstTop=${r.firstTop} active=${r.active ? `row${r.active.row}/aria${r.active.aria}${r.active.partlyHidden ? ' HIDDEN ' + r.active.partlyHidden : ''}${r.active.overlayMismatch ? ' MISMATCH ' + r.active.overlayMismatch : ''}` : '-'} issues=${r.issues.length ? JSON.stringify(r.issues.slice(0, 6)) : 0}`;
  out.push(line);
  console.log(line);
};
const raf = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60)))));

(async () => {
  const { browser, page, consoleMsgs } = await open(q);
  // 期待値の累積和
  const tot = await page.evaluate(() => {
    const rows = window.__rh3.getRows();
    const cum = new Float64Array(rows.length + 1);
    for (let i = 0; i < rows.length; i++) cum[i + 1] = cum[i] + window.__rh3.heightOf(i);
    window.__cum = cum;
    return { total: cum[rows.length], n: rows.length };
  });
  console.log('total logical height', tot);
  report(await checkLayout(page, 'top'));

  // つまみを引いたのと同じ: scrollTop を直接
  for (const f of [0.001, 0.1, 0.25, 0.5, 0.75, 0.9, 0.999, 1]) {
    await page.evaluate((f) => {
      const sc = document.querySelector('.ssg-scroll-container');
      sc.scrollTop = f * (sc.scrollHeight - sc.clientHeight);
    }, f);
    await raf(page);
    const r = await checkLayout(page, `scrollTop ${f}`);
    // 期待の先頭行(縮めて写す)
    const exp = await page.evaluate(({ f, first }) => {
      const sc = document.querySelector('.ssg-scroll-container');
      const cum = window.__cum;
      const n = cum.length - 1;
      return { firstLogicalTop: cum[first], frac: cum[first] / (cum[n]) };
    }, { f, first: r.first });
    r.label += ` (first row logical frac ${exp.frac.toFixed(4)})`;
    report(r);
  }

  // ホイール
  await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollTop = 7_000_000; });
  await raf(page);
  const sc = await page.locator('.ssg-scroll-container').boundingBox();
  await page.mouse.move(sc.x + 400, sc.y + 300);
  let prevFirst = null;
  for (let i = 0; i < 8; i++) {
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(150);
    const r = await checkLayout(page, `wheel +500 #${i}`);
    r.label += ` dFirst=${prevFirst == null ? '-' : r.first - prevFirst}`;
    prevFirst = r.first;
    report(r);
  }
  for (let i = 0; i < 4; i++) {
    await page.mouse.wheel(0, -500);
    await page.waitForTimeout(150);
    report(await checkLayout(page, `wheel -500 #${i}`));
  }

  // キー: Ctrl+Home → セルを押す → Ctrl+End / Ctrl+Home / PageDown
  await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollTop = 0; });
  await raf(page);
  await page.locator('.ssg-body-row[data-row-index="1"][data-pane="center"] .ssg-body-cell').nth(2).click();
  await raf(page);
  report(await checkLayout(page, 'click row1'));
  await page.keyboard.press('Control+End');
  await page.waitForTimeout(400);
  report(await checkLayout(page, 'Ctrl+End'));
  await page.keyboard.press('Control+Home');
  await page.waitForTimeout(400);
  report(await checkLayout(page, 'Ctrl+Home'));
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('PageDown');
    await page.waitForTimeout(120);
    report(await checkLayout(page, `PageDown #${i}`));
  }
  // 末尾付近で PageDown / ArrowDown
  await page.keyboard.press('Control+End');
  await page.waitForTimeout(300);
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('PageUp');
    await page.waitForTimeout(120);
    report(await checkLayout(page, `PageUp from end #${i}`));
  }
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(60);
  }
  report(await checkLayout(page, 'ArrowDown x10 near end'));
  // 真ん中で ArrowUp を続けて(背の高い行を通る)
  await page.evaluate(() => window.__rh3.gridRef.current.setActiveCell({ row: 500000, col: 2 }));
  await page.waitForTimeout(300);
  report(await checkLayout(page, 'setActiveCell 500000'));
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(50);
  }
  await page.waitForTimeout(200);
  report(await checkLayout(page, 'ArrowUp x15 from 500000'));

  // scrollToRow
  for (const [n, align] of [[0, 'start'], [1, 'start'], [500000, 'start'], [999999, 'start'], [500000, 'center'], [999999, 'end'], [123456, undefined], [999998, undefined]]) {
    await page.evaluate(({ n, align }) => window.__rh3.gridRef.current.scrollToRow(n, align ? { align } : undefined), { n, align });
    await page.waitForTimeout(300);
    const r = await checkLayout(page, `scrollToRow(${n}, ${align})`);
    const row = r.vis.find((v) => v.idx === n);
    r.label += row ? ` target top-header=${(row.top - r.headerBottom).toFixed(2)} bottom-gap=${(r.bodyBottom - row.bottom).toFixed(2)}` : ' TARGET NOT VISIBLE';
    report(r);
  }
  console.log('console:', JSON.stringify(consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)), null, 1));
  await browser.close();
})();
