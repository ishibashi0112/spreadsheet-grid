// 枠の HTML を PDF にして、ページの数を数える
const fs = require('fs');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
(async () => {
  const [src, dst] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const t0 = Date.now();
  await page.setContent(fs.readFileSync(src, 'utf8'), { waitUntil: 'load', timeout: 120000 });
  const style = await page.evaluate(() => [...document.querySelectorAll('style')].map((s) => s.textContent).join('\n'));
  fs.writeFileSync(dst.replace(/\.pdf$/, '.css.txt'), style);
  await page.pdf({ path: dst, format: 'A4', preferCSSPageSize: true });
  console.log('pdf ms', Date.now() - t0, 'bytes', fs.statSync(dst).size);
  await browser.close();
})();
