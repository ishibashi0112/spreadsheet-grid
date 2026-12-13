// 本番ビルドで: 最初の描画の時間・getRowHeight の呼び出し回数・高さの関数の切り替えの時間
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:5803/';
(async () => {
  for (const [q, switches] of [['n=1000000&h=dense', ['sparse', 'dense', 'flat', 'dense']], ['n=1000000&h=none', ['dense']], ['n=100000&h=dense', ['sparse']]]) {
    for (let run = 1; run <= 2; run++) {
      const browser = await chromium.launch();
      const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, reducedMotion: 'reduce' });
      await page.addInitScript(() => {
        window.__firstRows = null;
        const mo = new MutationObserver(() => {
          if (!window.__firstRows && document.querySelector('.ssg-body-row[data-row-index]:not([data-skeleton-row])')) { window.__firstRows = performance.now(); }
        });
        document.addEventListener('DOMContentLoaded', () => mo.observe(document.body, { childList: true, subtree: true }));
      });
      await page.goto(BASE + '?' + q);
      await page.waitForFunction(() => window.__firstRows && window.__rh3, null, { timeout: 120000 });
      await page.waitForTimeout(500);
      const r = await page.evaluate(() => { const f = window.__rh3.log.find((l) => l.kind === 'fetched'); return { fetchedAt: Math.round(f.t), firstRows: Math.round(window.__firstRows), renderMs: Math.round(window.__firstRows - f.t), calls: window.__rh3.stats.heightCalls }; });
      const sw = [];
      for (const h of switches) {
        const res = await page.evaluate(async (h) => {
          const c0 = window.__rh3.stats.heightCalls;
          const t0 = performance.now();
          window.__rh3.setOpts({ h });
          // 描画が終わるまで待つ(2 フレーム)
          await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
          return { h, ms: Math.round(performance.now() - t0), calls: window.__rh3.stats.heightCalls - c0 };
        }, h);
        sw.push(res);
        await page.waitForTimeout(300);
      }
      console.log(q, 'run', run, JSON.stringify(r), 'switch', JSON.stringify(sw));
      await browser.close();
    }
  }
})();
