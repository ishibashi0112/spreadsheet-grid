const { chromium } = require('/opt/node-tools/node_modules/playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:5803/';
const N = process.env.N || 1000000;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 }, reducedMotion: 'reduce' });
  await page.goto(BASE + `?min=1&n=${N}`);
  await page.waitForSelector('.ssg-body-row[data-row-index]');
  if (process.env.MODE) { await page.click(`[data-testid=${process.env.MODE}]`); await page.waitForTimeout(200); }
  await page.click('[data-testid=jump]'); await page.waitForTimeout(300);
  // 見えている行を 1 回押してから ↑ を続ける
  await page.evaluate((N) => { const g = window.__min.current; g.setActiveCell({ row: Math.floor(N / 2) + 6, col: 1 }); g.focus(); }, Number(N)); await page.waitForTimeout(200);
  const m = () => page.evaluate(() => { const hb = Math.max(...[...document.querySelectorAll('.ssg-header-row')].map((h) => h.getBoundingClientRect().bottom)); const ad = document.getElementById(document.querySelector('.ssg-shell').getAttribute('aria-activedescendant')); const r = ad.closest('.ssg-body-row').getBoundingClientRect(); return `row=${ad.closest('.ssg-body-row').getAttribute('data-row-key')} top-headerBottom=${(r.top - hb).toFixed(2)}`; });
  const res = [];
  for (let i = 0; i < 12; i++) { await page.keyboard.press('ArrowUp'); await page.waitForTimeout(120); res.push(await m()); }
  for (let i = 0; i < 3; i++) { await page.keyboard.press('PageUp'); await page.waitForTimeout(200); res.push('PgUp ' + await m()); }
  console.log(`N=${N} mode=${process.env.MODE || 'var'}\n  ` + res.join('\n  '));
  await page.screenshot({ path: `/tmp/dogfood-rh/RH3/shots/minrepro-a-${process.env.MODE || 'var'}.png`, clip: { x: 0, y: 0, width: 400, height: 200 } });
  await browser.close();
})();
