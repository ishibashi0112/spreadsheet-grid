const { open } = require('./lib.cjs');
(async () => {
  const { browser, page } = await open(process.env.Q || 'h=none', { reducedMotion: 'reduce' });
  await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.focus(); });
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Control+End'); await page.waitForTimeout(500);
  const r = await page.evaluate(() => { const cells = [...document.querySelectorAll('.ssg-row-header-cell, [role=rowheader]')].filter((c) => c.innerText.trim() === '1000000'); return cells.map((c) => ({ text: c.innerText, sw: c.scrollWidth, cw: c.clientWidth, w: Math.round(c.getBoundingClientRect().width), ovf: getComputedStyle(c).overflow, to: getComputedStyle(c).textOverflow })); });
  console.log(JSON.stringify(r));
  const b = await page.evaluate(() => { const c = [...document.querySelectorAll('.ssg-row-header-cell, [role=rowheader]')].find((c) => c.innerText.trim() === '1000000'); const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await page.screenshot({ path: process.env.OUT, clip: { x: 0, y: b.y - 40, width: 300, height: b.h + 50 } });
  await browser.close();
})();
