// ページを開いたときに読む JS の gzip の合計
const { chromium } = require('playwright');
const zlib = require('zlib');
(async () => {
  const path = process.argv[2] ?? '/';
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const files = new Map();
  page.on('response', async (res) => {
    const url = res.url();
    if (!url.endsWith('.js') && !url.includes('.js?')) return;
    try {
      const body = await res.body();
      files.set(url, { raw: body.length, gz: zlib.gzipSync(body, { level: 9 }).length });
    } catch {}
  });
  await page.goto('http://localhost:3792' + path);
  await page.waitForSelector('[role="gridcell"]', { timeout: 30000 });
  await page.waitForTimeout(3000);
  let raw = 0, gz = 0;
  for (const [u, s] of files) { raw += s.raw; gz += s.gz; }
  console.log(path, 'files', files.size, 'raw', (raw / 1024).toFixed(1), 'KB gzip', (gz / 1024).toFixed(1), 'KB');
  for (const [u, s] of [...files].sort((a, b) => b[1].gz - a[1].gz).slice(0, 6)) console.log('  ', (s.gz / 1024).toFixed(1), u.split('/').pop());
  await browser.close();
})();
