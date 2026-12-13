const { chromium } = require('/opt/node-tools/node_modules/playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:5803/';
const N = process.env.N || 30000;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 }, reducedMotion: 'reduce' });
  const msgs = []; page.on('console', (m) => msgs.push(m.text())); page.on('pageerror', (e) => msgs.push(String(e)));
  await page.goto(BASE + `?min=1&n=${N}`);
  await page.waitForSelector('.ssg-body-row[data-row-index]');
  const first = () => page.evaluate(() => { const sc = document.querySelector('.ssg-scroll-container'); const hb = Math.max(...[...document.querySelectorAll('.ssg-header-row')].map((h) => h.getBoundingClientRect().bottom)); const rows = [...document.querySelectorAll('.ssg-body-row[data-row-index]')].filter((r) => r.getBoundingClientRect().bottom > hb + 1).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top); return `first=${rows[0].getAttribute('data-row-key')} scrollTop=${Math.round(sc.scrollTop)} scrollHeight=${sc.scrollHeight}`; });
  for (const [from, to] of [['var', 'none'], ['none', 'var'], ['var', 'flat'], ['flat', 'var']]) {
    await page.click(`[data-testid=${from}]`); await page.waitForTimeout(200);
    await page.click('[data-testid=jump]'); await page.waitForTimeout(300);
    const a = await first();
    await page.click(`[data-testid=${to}]`); await page.waitForTimeout(400);
    const b = await first();
    console.log(`${from} -> ${to}: ${a}  =>  ${b}`);
  }
  await page.screenshot({ path: `/tmp/dogfood-rh/RH3/shots/minrepro-${N}.png` });
  console.log('console', msgs);
  await browser.close();
})();
