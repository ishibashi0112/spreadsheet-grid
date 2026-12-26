import { createServer } from 'node:http'; import { readFileSync } from 'node:fs'; import playwright from '/home/user/spreadsheet-grid/node_modules/playwright-core/index.js';
const types = { js: 'text/javascript', css: 'text/css', html: 'text/html' };
const s = createServer((q, r) => { const f = q.url.split('?')[0]; try { const body = readFileSync('/tmp/card-spike-dist' + (f === '/' ? '/index.html' : f)); r.setHeader('content-type', types[(f === '/' ? 'x.html' : f).split('.').pop()] ?? 'text/plain'); r.end(body); } catch { r.statusCode = 404; r.end(); } }).listen(5196);
const b = await playwright.chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--js-flags=--expose-gc'] });
for (const v of ['table', 'cards']) {
  const p = await (await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true })).newPage();
  const cdp = await p.context().newCDPSession(p); await cdp.send('Performance.enable');
  const m = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
  await p.goto(`http://127.0.0.1:5196/?s=big&v=${v}&bare=1`); await p.waitForSelector(v === 'cards' ? '.ssg-card' : '.ssg-body-cell', { timeout: 60000 }); await p.waitForTimeout(1500);
  const run = async (name, step, n) => { const a = await m(); await p.evaluate(async ([step, n]) => { const e = document.querySelector('.ssg-scroll-container'); for (let i = 0; i < n; i++) { e.scrollTop += step; await new Promise((r) => requestAnimationFrame(() => r())); } await new Promise((r) => setTimeout(r, 300)); }, [step, n]); const z = await m(); console.log(v.padEnd(6), name, `JS ${((z.ScriptDuration - a.ScriptDuration) * 1000 / n).toFixed(1)}ms  配置 ${((z.LayoutDuration - a.LayoutDuration) * 1000 / n).toFixed(1)}ms  スタイル ${((z.RecalcStyleDuration - a.RecalcStyleDuration) * 1000 / n).toFixed(1)}ms / 1 回`); };
  await run('少しずつ 60px ', 60, 150); await run('遠くへ 90,000px', 90000, 60);
  await p.evaluate(() => window.spike.grid.current.scrollToBottom()); await p.waitForTimeout(600);
  const end = await p.evaluate((cards) => { const c = document.querySelector('.ssg-scroll-container').getBoundingClientRect(); const all = [...document.querySelectorAll(cards ? '.ssg-card' : '.ssg-body-row')]; const l = all.reduce((x, y) => (y.getBoundingClientRect().bottom > x.getBoundingClientRect().bottom ? y : x)); return [l.dataset.rowKey, Math.round(l.getBoundingClientRect().bottom - c.bottom), Math.round(performance.memory.usedJSHeapSize / 1e6)]; }, v === 'cards');
  console.log(v.padEnd(6), '末尾', end.join(' / '));
  const t = await p.evaluate(async () => { const t0 = performance.now(); window.spike.setView(document.querySelector('.ssg-card') ? 'table' : 'cards'); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); return Math.round(performance.now() - t0); });
  console.log(v.padEnd(6), `もう一方へ切り替え ${t}ms`);
}
await b.close(); s.close();