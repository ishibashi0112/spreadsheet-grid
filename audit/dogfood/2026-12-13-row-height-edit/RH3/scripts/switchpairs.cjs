const { open, checkLayout } = require('./lib.cjs');
const n = process.argv[2] || '1000000';
const target = Number(process.argv[3] || 500000);
const pairs = (process.argv[4] || 'dense:none,none:dense,sparse:none,none:sparse,dense:sparse,sparse:dense,tall:dense').split(',').map((s) => s.split(':'));
(async () => {
  for (const [from, to] of pairs) {
    const { browser, page, consoleMsgs } = await open(`n=${n}&h=${from}`, { reducedMotion: 'reduce' });
    await page.evaluate((t) => window.__rh3.gridRef.current.scrollToRow(t, { align: 'start' }), target);
    await page.waitForTimeout(300);
    const a = await checkLayout(page, 'a', { byKey: true });
    const stA = a.scrollTop;
    await page.selectOption('[data-opt="h"]', to);
    await page.waitForTimeout(600);
    const b = await checkLayout(page, 'b', { byKey: true });
    console.log(`${from} -> ${to}: first ${a.first}(${a.firstTop}) st=${Math.round(stA)}/${a.scrollHeight}  =>  first ${b.first}(${b.firstTop}) st=${Math.round(b.scrollTop)}/${b.scrollHeight} ${b.first === a.first ? 'OK' : 'MOVED'} issues=${b.issues.length}`, consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)).map((m) => m.text).join(' | '));
    await browser.close();
  }
})();
