// 英語の表で 2.0 の既定の新しい案内が英語か。usage: node t-bnotice.cjs port
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], locale: 'en-US' });
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${process.argv[2]}/?run=0&rows=200`);
  await page.waitForSelector('.ssg-body-cell'); await page.waitForTimeout(500);
  const cells = page.locator('.ssg-body-row .ssg-body-cell[data-ssg-col-key]');
  const keys = await page.evaluate(() => [...new Set([...document.querySelectorAll('[data-ssg-col-key]')].map((e) => e.getAttribute('data-ssg-col-key')))]);
  console.log('cols', keys.join(','));
  const rowKeys = await page.evaluate(() => [...new Set([...document.querySelectorAll('.ssg-body-row[data-row-key]')].map((e) => e.getAttribute('data-row-key')))].slice(0, 8));
  const c = (r, k) => page.locator(`[data-row-key="${r}"] [data-ssg-col-key="${k}"]`).first();
  const numKey = keys.find((k) => /price|last|change/i.test(k)) || keys[2];
  const k2 = keys.find((k) => /volume/i.test(k)) || keys[4];
  await c(rowKeys[1], numKey).click();
  await c(rowKeys[4], k2).click({ modifiers: ['Control'] });
  await page.keyboard.press('Control+c'); await page.waitForTimeout(300);
  const notice = await page.evaluate(() => [...document.querySelectorAll('[role="status"], [role="alert"], .ssg-grid-notice, [class*="notice"]')].map((e) => e.className + ': ' + e.textContent.trim()).filter((t) => t.split(': ')[1]));
  console.log('notice after copy', JSON.stringify(notice));
  await page.keyboard.press('Control+v'); await page.waitForTimeout(300);
  const notice2 = await page.evaluate(() => [...document.querySelectorAll('[role="status"], [role="alert"], [class*="notice"]')].map((e) => e.className + ': ' + e.textContent.trim()).filter((t) => t.split(': ')[1]));
  console.log('notice after paste', JSON.stringify(notice2));
  const cjk = await page.evaluate(() => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (/[\u3000-\u30ff\u4e00-\u9fff]/.test(n.textContent)) out.push(n.textContent.slice(0, 60)); for (const e of document.querySelectorAll('*')) for (const a of e.attributes) if (/[\u3000-\u30ff\u4e00-\u9fff]/.test(a.value)) out.push(a.name + '=' + a.value.slice(0, 60)); return out; });
  console.log('cjk', JSON.stringify(cjk));
  await page.screenshot({ path: '/tmp/dogfood/P6/out/B-v2-notice.png' });
  await browser.close();
})();
