// 真ん中と末尾の近くでのキー操作。アクティブセルが全部見えているか
const { open, checkLayout } = require('./lib.cjs');
const q = process.argv[2] || '';
const start = Number(process.argv[3] || 500000);
(async () => {
  const { browser, page, consoleMsgs } = await open(q, { reducedMotion: 'reduce' });
  const summary = {};
  const note = (k, r) => {
    summary[k] = summary[k] || { n: 0, hidden: [], mismatch: [], issues: [] };
    const s = summary[k];
    s.n++;
    if (!r.active || r.active.row == null) s.hidden.push(`${r.label}: active row not rendered`);
    else if (r.active.partlyHidden) s.hidden.push(`${r.label}: row ${r.active.row} ${r.active.partlyHidden}`);
    if (r.active && r.active.overlayMismatch) s.mismatch.push(`${r.label}: ${r.active.overlayMismatch}`);
    if (r.issues.length) s.issues.push(`${r.label}: ${r.issues.join('; ')}`);
  };
  await page.evaluate((start) => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: start, col: 2 }, { scrollIntoView: true }); g.focus(); }, start);
  await page.waitForTimeout(300);
  note('init', await checkLayout(page, 'init'));
  for (const [key, times] of [['PageDown', 15], ['PageUp', 15], ['ArrowDown', 40], ['ArrowUp', 40], ['PageUp', 5], ['PageDown', 5]]) {
    for (let i = 0; i < times; i++) {
      await page.keyboard.press(key);
      await page.waitForTimeout(90);
      note(key, await checkLayout(page, `${key} #${i}`));
    }
  }
  for (const [k, s] of Object.entries(summary)) {
    console.log(`${k}: steps=${s.n} hidden=${s.hidden.length} mismatch=${s.mismatch.length} issues=${s.issues.length}`);
    for (const x of [...s.hidden.slice(0, 5), ...s.mismatch.slice(0, 3), ...s.issues.slice(0, 3)]) console.log('   ', x);
  }
  const fin = await checkLayout(page, 'final');
  console.log('final active', fin.active?.row, 'console', consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
