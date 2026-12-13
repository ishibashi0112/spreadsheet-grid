const { chromium } = require('/opt/node-tools/node_modules/playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:5803/';
const N = process.env.N || 30000;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 }, reducedMotion: 'reduce' });
  const msgs = []; page.on('console', (m) => msgs.push(m.text())); page.on('pageerror', (e) => msgs.push(String(e)));
  await page.goto(BASE + `?min2=1&n=${N}`);
  await page.waitForSelector('.ssg-body-row[data-row-index]');
  const first = () => page.evaluate(() => { const sc = document.querySelector('.ssg-scroll-container'); const hb = Math.max(...[...document.querySelectorAll('.ssg-header-row')].map((h) => h.getBoundingClientRect().bottom)); const rows = [...document.querySelectorAll('.ssg-body-row[data-row-index]')].filter((r) => r.getBoundingClientRect().bottom > hb + 1).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top); return `first=${rows[0].getAttribute('data-row-key')} top=${(rows[0].getBoundingClientRect().top - hb).toFixed(1)} scrollTop=${Math.round(sc.scrollTop)} scrollHeight=${sc.scrollHeight}`; });
  await page.click('[data-testid=jump]'); await page.waitForTimeout(300);
  console.log('tall  :', await first());
  await page.click('[data-testid=short]'); await page.waitForTimeout(400);
  console.log('short :', await first());
  await page.click('[data-testid=tall]'); await page.waitForTimeout(400);
  console.log('tall  :', await first());
  // 上の方(スクロール位置が新しい合計より上)では?
  await page.evaluate(() => window.__min.current.scrollToRow(3000, { align: 'start' })); await page.waitForTimeout(300);
  console.log('tall row3001:', await first());
  await page.click('[data-testid=short]'); await page.waitForTimeout(400);
  console.log('short:', await first());
  console.log('console', msgs.filter((m) => !/vite|DevTools/.test(m)));
  await browser.close();
})();
