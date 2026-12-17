const { chromium } = require('playwright');
const zlib = require('zlib');
(async () => {
  const base = process.argv[2] ?? 'http://localhost:3512';
  const path = process.argv[3] ?? '/';
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const scripts = [];
  let phase = 'initial';
  page.on('response', async (r) => {
    const url = r.url();
    if (r.request().resourceType() !== 'script') return;
    const p = phase;
    try {
      const body = await r.body();
      scripts.push({ url: url.replace(base, ''), raw: body.length, gz: zlib.gzipSync(body, { level: 9 }).length, phase: p, grid: /ssg-body-row|ssg-root/.test(body.toString()) });
    } catch (e) {}
  });
  await page.goto(base + path, { waitUntil: 'load' });
  await page.waitForTimeout(300);
  phase = 'idle';
  await page.waitForTimeout(4000);
  const html = await page.content();
  const sum = (ph) => scripts.filter((s) => s.phase === ph).reduce((a, s) => a + s.gz, 0);
  for (const s of scripts.sort((a, b) => b.gz - a.gz)) console.log(s.phase, (s.gz / 1024).toFixed(2), (s.raw / 1024).toFixed(1), s.grid ? 'GRID' : '', s.url);
  console.log('initial gz KB', (sum('initial') / 1024).toFixed(2), 'idle gz KB', (sum('idle') / 1024).toFixed(2));
  const resp = await (await fetch(base + path)).text();
  console.log('html raw KB', (resp.length / 1024).toFixed(1), 'gz', (zlib.gzipSync(resp).length / 1024).toFixed(1));
  await browser.close();
})();
