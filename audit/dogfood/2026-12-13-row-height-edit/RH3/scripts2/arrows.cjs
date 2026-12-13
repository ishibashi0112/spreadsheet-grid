// エディタの中の ↓ / ↑(数値・日付・選択・1 行の文字)。セル単位 / 行単位 / 1.19.0
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:5803/';
const Q = process.env.Q || '';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, reducedMotion: 'reduce' });
  const msgs = []; page.on('console', (m) => msgs.push(m.text())); page.on('pageerror', (e) => msgs.push(String(e)));
  await page.goto(BASE + '?n=1000&h=none&' + Q);
  await page.waitForFunction(() => window.__rh3 && !document.querySelector('.ssg-root--loading') && document.querySelector('.ssg-body-row[data-row-index]:not([data-skeleton-row])'), null, { timeout: 60000 });
  const ae = () => page.evaluate(() => { const a = document.activeElement; return `${a.tagName}[${a.type || ''}] ${a.getAttribute('aria-label') || a.className.slice(0, 20)} val=${a.value ?? ''}`; });
  for (const [col, key, field] of [[5, 'ArrowDown', 'amount'], [5, 'ArrowUp', 'amount'], [1, 'ArrowDown', 'date'], [2, 'ArrowDown', 'dept']]) {
    const row = 20 + col;
    await page.evaluate(({ row, col }) => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row, col }); g.focus(); }, { row, col });
    await page.waitForTimeout(150);
    const before = await page.evaluate(({ row, field }) => window.__rh3.getRows()[row][field], { row, field });
    await page.keyboard.press('F2'); await page.waitForTimeout(200);
    await page.keyboard.press(key); await page.waitForTimeout(250);
    const mid = await ae();
    const act = await page.evaluate(() => JSON.stringify(window.__rh3.gridRef.current.getActiveCell()));
    await page.keyboard.press('Escape'); await page.waitForTimeout(150); await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    const after = await page.evaluate(({ row, field }) => window.__rh3.getRows()[row][field], { row, field });
    console.log(`${field} ${key}: focus ${mid} active ${act} | rows ${before} -> ${after}`);
  }
  console.log('console', msgs.filter((m) => !/vite|DevTools/.test(m)));
  await browser.close();
})();
