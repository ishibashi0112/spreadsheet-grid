const { chromium } = require('playwright');
const zlib = require('zlib');
(async () => {
  const kill = setTimeout(() => { console.log('TIMEOUT'); process.exit(2); }, 200000);
  const browser = await chromium.launch();
  const result = {};
  for (const name of ['std', 'af', 'print', 'both']) {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const page = await ctx.newPage();
    const scripts = new Map();
    let phase = 'load';
    page.on('response', async (res) => {
      const url = res.url();
      if (!url.includes('/_next/static/') || !url.endsWith('.js')) return;
      try { const body = await res.body(); scripts.set(url, { phase, raw: body.length, gz: zlib.gzipSync(body, { level: 9 }).length }); } catch {}
    });
    await page.goto('http://localhost:3812/size/' + name, { waitUntil: 'load' });
    await page.waitForSelector('.ssg-body-row');
    phase = 'idle';
    await page.waitForTimeout(3000);
    phase = 'open';
    // open tool panel filters via column menu
    await page.locator('.ssg-body-row [data-ssg-col-key="name"]').first().click();
    await page.keyboard.press('Alt+ArrowDown');
    await page.waitForTimeout(300);
    await page.getByRole('menuitem', { name: /フィルターの管理|Manage filters/ }).click().catch((e) => console.log('menu err', e.message.slice(0, 80)));
    await page.waitForTimeout(1500);
    const builder = await page.locator('.ssg-advanced-filter').count();
    const sum = (ph) => [...scripts.values()].filter((s) => s.phase === ph).reduce((a, s) => a + s.gz, 0) / 1024;
    result[name] = { load: sum('load').toFixed(2), idle: sum('idle').toFixed(2), open: sum('open').toFixed(2), builder, files: [...scripts.entries()].map(([u, s]) => `${s.phase} ${u.split('/').pop()} ${(s.gz / 1024).toFixed(2)}`) };
    await ctx.close();
  }
  for (const [k, v] of Object.entries(result)) {
    console.log(`== ${k}: load ${v.load}KB idle ${v.idle}KB open ${v.open}KB builder ${v.builder}`);
    v.files.filter((f) => !f.startsWith('load')).forEach((f) => console.log('   ', f));
  }
  // load-phase file diff std vs others
  const base = new Set(result.std.files.filter((f) => f.startsWith('load')).map((f) => f.split(' ')[1]));
  for (const k of ['af', 'print', 'both']) console.log(k, 'extra load files', result[k].files.filter((f) => f.startsWith('load') && !base.has(f.split(' ')[1])));
  console.log('std load files', result.std.files.filter((f) => f.startsWith('load')));
  await browser.close();
  clearTimeout(kill);
})();
