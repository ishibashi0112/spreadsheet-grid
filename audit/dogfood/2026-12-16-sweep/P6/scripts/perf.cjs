// 本番ビルドの速さとメモリ。usage: node perf.cjs <port> <app B|H|A> <tag>
const { chromium } = require('playwright');
const port = process.argv[2];
const app = process.argv[3];
const tag = process.argv[4] || '';
const init = () => {
  window.__lt = [];
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(e.duration); }).observe({ type: 'longtask', buffered: true });
  } catch {}
  window.__frames = (ms) => new Promise((res) => { let n = 0; const t0 = performance.now(); let worst = 0; let last = t0; const f = (t) => { n++; worst = Math.max(worst, t - last); last = t; if (t - t0 < ms) requestAnimationFrame(f); else res({ n, worst: Math.round(worst) }); }; requestAnimationFrame(f); });
};
async function heap(cdp) {
  await cdp.send('HeapProfiler.collectGarbage');
  await cdp.send('HeapProfiler.collectGarbage');
  const h = await cdp.send('Runtime.getHeapUsage');
  return +(h.usedSize / 1048576).toFixed(1);
}
const lt = (page) => page.evaluate(() => { const a = window.__lt; window.__lt = []; return { n: a.length, sum: Math.round(a.reduce((x, y) => x + y, 0)), max: Math.round(Math.max(0, ...a)) }; });
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1, locale: 'ja-JP' });
  await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('HeapProfiler.enable');
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  let jsBytes = 0;
  page.on('response', async (r) => { if (/\.js(\?|$)/.test(r.url())) { try { jsBytes += (await r.body()).length; } catch {} } });
  const q = app === 'B' ? '?run=0&rows=2000' : '';
  const t0 = Date.now();
  await page.goto(`http://localhost:${port}/${q}`);
  await page.locator('.ssg-body-cell').first().waitFor();
  const firstCell = Date.now() - t0;
  await page.waitForTimeout(1500);
  const r = { tag, app, firstCellMs: firstCell, jsKB: Math.round(jsBytes / 1024), loadLT: await lt(page), heapLoadMB: await heap(cdp) };
  const body = page.locator('.ssg-body-scroll, .ssg-scroll, .ssg-body').first();
  const bb = await page.locator('.ssg-body-cell').first().boundingBox();
  // スクロール: ホイール 40 回 x 400px
  await page.mouse.move(bb.x + 300, bb.y + 200);
  await lt(page);
  const fr = page.evaluate(() => window.__frames(4000));
  const s0 = Date.now();
  for (let i = 0; i < 40; i++) { await page.mouse.wheel(0, 400); await page.waitForTimeout(50); }
  r.scrollWallMs = Date.now() - s0;
  r.scrollFrames = await fr;
  r.scrollLT = await lt(page);
  if (app === 'B') {
    await page.keyboard.press('Control+Home').catch(() => {});
    // 流れる値: 2000 行 / 250ms ごとに 100 行
    await page.goto(`http://localhost:${port}/?run=1&rows=2000&n=100&ms=250`);
    await page.locator('.ssg-body-cell').first().waitFor();
    await page.waitForTimeout(1000);
    await lt(page);
    const h1 = await heap(cdp);
    const fr2 = await page.evaluate(() => window.__frames(8000));
    r.feedFrames8s = fr2;
    r.feedLT = await lt(page);
    r.feedHeapStartMB = h1;
    r.feedHeapEndMB = await heap(cdp);
  }
  if (app === 'H') {
    for (const name of ['すべて開く', 'すべて閉じる', 'すべて開く']) {
      const b = page.getByRole('button', { name, exact: true }).first();
      if (!(await b.count())) { r['btn_' + name] = 'none'; continue; }
      await lt(page);
      const t = await page.evaluate(() => performance.now());
      await b.click();
      const d = await page.evaluate((t) => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => res(Math.round(performance.now() - t))))), t);
      await page.waitForTimeout(500);
      r['toggle_' + name] = { ms: d, lt: await lt(page) };
    }
    r.heapExpandedMB = await heap(cdp);
    const fr3 = page.evaluate(() => window.__frames(4000));
    for (let i = 0; i < 40; i++) { await page.mouse.wheel(0, 600); await page.waitForTimeout(50); }
    r.scrollExpandedFrames = await fr3;
    r.scrollExpandedLT = await lt(page);
  }
  r.errors = errs.length;
  console.log(JSON.stringify(r));
  await browser.close();
})();
