// n=30000(縮めない表)で高さの関数を切り替えたとき見ている行が動くか。順番を変えて何度か
const { open, checkLayout } = require('../scripts/lib.cjs');
const q = process.argv[2] || 'n=30000';
const target = Number(process.argv[3] || 15000);
const seq = (process.env.SEQ || 'tall,dense,tall,dense,sparse,tall,dense').split(',');
(async () => {
  const { browser, page, consoleMsgs } = await open(q, { reducedMotion: 'reduce' });
  await page.evaluate((t) => window.__rh3.gridRef.current.scrollToRow(t, { align: 'start' }), target);
  await page.waitForTimeout(300);
  const st = () => page.evaluate(() => Math.round(document.querySelector('.ssg-scroll-container').scrollTop) + '/' + document.querySelector('.ssg-scroll-container').scrollHeight);
  let r = await checkLayout(page, 'before', { byKey: true });
  console.log('before first', r.first, r.firstTop, await st());
  for (const h of seq) {
    await page.selectOption('[data-opt="h"]', h);
    const samples = [];
    for (const w of [0, 16, 50, 100, 300, 800]) {
      await page.waitForTimeout(w);
      const rr = await checkLayout(page, h, { byKey: true, expectHeights: false });
      samples.push(`${rr.first}@${rr.firstTop}(${await st()})`);
    }
    console.log(`-> ${h}:`, samples.join(' '));
  }
  console.log('console', consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
