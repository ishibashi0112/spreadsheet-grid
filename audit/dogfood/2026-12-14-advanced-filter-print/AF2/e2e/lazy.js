const { chromium } = require('playwright');
const zlib = require('zlib');
(async () => {
  const kill = setTimeout(() => { console.log('TIMEOUT'); process.exit(2); }, 120000);
  const browser = await chromium.launch();
  for (const mode of ['immediate', 'afterIdle']) {
    const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 } });
    await ctx.addInitScript(() => { window.__af2NoRandomFail = true; });
    const page = await ctx.newPage();
    const logs = [];
    page.on('console', (m) => { if (m.type() !== 'log') logs.push(`[${m.type()}] ${m.text()}`); });
    page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
    let phase = 'load';
    const files = [];
    page.on('response', async (res) => { const u = res.url(); if (!u.includes('/_next/static/') || !u.endsWith('.js')) return; try { const b = await res.body(); files.push(`${phase} ${u.split('/').pop()} ${(zlib.gzipSync(b, { level: 9 }).length / 1024).toFixed(2)}KB`); } catch {} });
    await page.goto('http://localhost:3812/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ssg-root');
    if (mode === 'afterIdle') { phase = 'idle'; await page.waitForTimeout(4000); }
    phase = 'open';
    const t0 = Date.now();
    await page.getByRole('button', { name: 'Advanced filter', exact: true }).click();
    await page.waitForSelector('.ssg-advanced-filter', { timeout: 10000 });
    const ms = Date.now() - t0;
    await page.waitForTimeout(800);
    console.log(`== ${mode}: builder shown after ${ms}ms; active`, await page.evaluate(() => { const a = document.activeElement; return a && (a.getAttribute('aria-label') || a.textContent.slice(0, 30)) + ' <' + a.tagName + '>'; }));
    files.filter((f) => !f.startsWith('load')).forEach((f) => console.log('   ', f));
    console.log('   load total', files.filter((f) => f.startsWith('load')).length, 'files');
    console.log('   logs', logs.slice(0, 5));
    await ctx.close();
  }
  await browser.close();
  clearTimeout(kill);
})();
