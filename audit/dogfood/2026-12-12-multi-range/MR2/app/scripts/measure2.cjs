const { chromium } = require('playwright');
const zlib = require('zlib');
(async () => {
  const path = process.argv[2] ?? '/';
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const files = [];
  let phase = 'initial';
  page.on('response', async (res) => {
    const url = res.url();
    if (!/\.js(\?|$)/.test(url)) return;
    const ph = phase;
    try {
      const body = await res.body();
      files.push({ url, ph, gz: zlib.gzipSync(body, { level: 9 }).length });
    } catch {}
  });
  await page.goto('http://localhost:3792' + path, { waitUntil: 'load' });
  await page.waitForSelector('[role="gridcell"]', { timeout: 30000 });
  await page.waitForTimeout(500);
  phase = 'idle';
  await page.waitForTimeout(3000);
  const sum = (ph) => files.filter((f) => f.ph === ph).reduce((a, f) => a + f.gz, 0) / 1024;
  console.log(path.padEnd(16), 'initial', sum('initial').toFixed(1), 'KB  later', sum('idle').toFixed(1), 'KB');
  await browser.close();
})();
