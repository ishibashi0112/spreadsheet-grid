// scrollToRow(start/auto/end) の位置の誤差と、クリックの当たり
const { open, checkLayout } = require('./lib.cjs');
const q = process.argv[2] || '';
(async () => {
  const { browser, page, consoleMsgs } = await open(q, { reducedMotion: 'reduce' });
  const n = await page.evaluate(() => window.__rh3.getRows().length);
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const targets = [0, 1, 2, 3, 10, 1000, 250000, 333333, 500000, 666666, 750000, 900000, 999000, 999990, n - 2, n - 1];
  for (let i = 0; i < 14; i++) targets.push(Math.floor(rnd() * n));
  const res = { start: [], end: [], center: [] };
  for (const align of ['start', 'end', 'center']) {
    for (const t of targets) {
      await page.evaluate(({ t, align }) => window.__rh3.gridRef.current.scrollToRow(t, { align }), { t, align });
      await page.waitForTimeout(150);
      const r = await checkLayout(page, `scrollToRow ${t} ${align}`, { expectHeights: true });
      const row = r.vis.find((v) => v.idx === t);
      if (!row) { res[align].push(`${t}: NOT VISIBLE (vis ${r.first}..${r.last})`); continue; }
      const off = align === 'start' ? row.top - r.headerBottom : align === 'end' ? r.bodyBottom - row.bottom : ((row.top + row.bottom) / 2 - (r.headerBottom + r.bodyBottom) / 2);
      res[align].push(`${t}: ${off.toFixed(2)}${r.issues.length ? ' ISSUES ' + r.issues.join(';') : ''}`);
    }
  }
  for (const [k, v] of Object.entries(res)) {
    const nums = v.map((s) => parseFloat(s.split(': ')[1])).filter((x) => !Number.isNaN(x));
    console.log(`${k}: min=${Math.min(...nums).toFixed(2)} max=${Math.max(...nums).toFixed(2)}`);
    console.log('   ', v.join(' | '));
  }
  // クリックの当たり
  const clickRes = [];
  for (const pos of [0.2, 0.5, 0.8, 0.999]) {
    await page.evaluate((pos) => { const sc = document.querySelector('.ssg-scroll-container'); sc.scrollTop = pos * (sc.scrollHeight - sc.clientHeight); }, pos);
    await page.waitForTimeout(200);
    const box = await page.locator('.ssg-scroll-container').boundingBox();
    const hb = await page.evaluate(() => Math.max(...[...document.querySelectorAll('.ssg-header-row')].map((h) => h.getBoundingClientRect().bottom)));
    for (const fy of [0.05, 0.3, 0.6, 0.95]) {
      const y = hb + 2 + fy * (box.y + box.height - hb - 20);
      const x = box.x + 600;
      const under = await page.evaluate(({ x, y }) => {
        const el = document.elementFromPoint(x, y);
        const row = el?.closest('.ssg-body-row');
        return row ? row.getAttribute('data-row-index') : null;
      }, { x, y });
      await page.mouse.click(x, y);
      await page.waitForTimeout(120);
      const r = await checkLayout(page, 'click');
      clickRes.push(`pos${pos} y${fy}: under=${under} active=${r.active?.row}${String(under) !== String(r.active?.row) ? ' MISMATCH' : ''}${r.active?.partlyHidden ? ' HIDDEN' : ''}`);
    }
  }
  console.log(clickRes.join('\n'));
  console.log('console', consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
