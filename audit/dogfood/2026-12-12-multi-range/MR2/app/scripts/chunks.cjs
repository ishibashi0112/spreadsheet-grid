const { chromium } = require('playwright');
const zlib = require('zlib');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const files = [];
  page.on('response', async (res) => {
    if (!/\.js(\?|$)/.test(res.url())) return;
    try { const b = await res.body(); files.push({ u: res.url().split('/').pop(), gz: zlib.gzipSync(b, { level: 9 }).length, s: b.toString() }); } catch {}
  });
  await page.goto('http://localhost:3792' + process.argv[2]);
  await page.waitForSelector('[role="gridcell"]');
  await page.waitForTimeout(3000);
  for (const f of files.sort((a, b) => b.gz - a.gz)) {
    const tags = [];
    if (/react-dom|__reactFiber|scheduler/.test(f.s) && f.s.includes('createRoot')) tags.push('react-dom');
    if (f.s.includes('ssg-filter-popover') || f.s.includes('ColumnFilterPopover')) tags.push('filter-popover');
    if (f.s.includes('ssg-tool-panel')) tags.push('tool-panel');
    if (f.s.includes('createSpreadsheetGrid') || f.s.includes('ssg-root')) tags.push('grid');
    if (f.s.includes('SKU-')) tags.push('app');
    console.log((f.gz / 1024).toFixed(1).padStart(6), f.u, tags.join(','));
  }
  await browser.close();
})();
