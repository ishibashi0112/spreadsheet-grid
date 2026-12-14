// node render.cjs <html> <outprefix> [maxPages]
const fs = require('fs');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
(async () => {
  const [, , file, out, maxPages = '3'] = process.argv;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(fs.readFileSync(file, 'utf8'), { waitUntil: 'load' });
  const t0 = Date.now();
  await page.pdf({ path: `${out}.pdf`, format: 'A4', preferCSSPageSize: true });
  console.log('pdf ms', Date.now() - t0);
  await browser.close();
  const info = execFileSync('pdfinfo', [`${out}.pdf`]).toString();
  console.log(info.split('\n').filter((l) => /Pages|Page size/.test(l)).join(' | '));
  execFileSync('pdftoppm', ['-png', '-r', '60', '-f', '1', '-l', maxPages, `${out}.pdf`, out]);
  console.log(fs.readdirSync(require('path').dirname(out)).filter((f) => f.startsWith(require('path').basename(out)) && f.endsWith('.png')).join(' '));
})();
