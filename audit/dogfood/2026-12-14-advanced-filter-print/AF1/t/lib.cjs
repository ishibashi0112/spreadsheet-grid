const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:5811/';
async function open(opts = {}) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: opts.viewport || { width: 1500, height: 900 }, deviceScaleFactor: opts.dsf || 1, ...(opts.context || {}) });
  const page = await context.newPage();
  const consoleMsgs = [];
  page.on('console', (m) => { if (m.type() !== 'debug') consoleMsgs.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => consoleMsgs.push(`[pageerror] ${e.message}`));
  if (!opts.keepStorage) {
    await page.addInitScript(() => { if (!sessionStorage.getItem('__inited')) { localStorage.clear(); sessionStorage.setItem('__inited', '1'); } });
  }
  if (opts.init) await page.addInitScript(opts.init);
  await page.goto(BASE + (opts.query || ''));
  await page.waitForFunction(() => window.__af1 && window.__af1.grid() && window.__af1.grid().getRowCounts().total > 0, null, { timeout: 30000 });
  await page.waitForTimeout(300);
  return { browser, context, page, consoleMsgs };
}
// 表の行数(ハンドルの getRowCounts)
async function counts(page) { return page.evaluate(() => window.__af1.grid().getRowCounts()); }
// 見えている(絞り込み後の)すべての行の id
async function viewIds(page) {
  return page.evaluate(() => {
    const d = window.__af1.grid().getExportData({ scope: 'view', includeRowKeys: true });
    return d.rowKeys ? d.rowKeys : d.rows.map((r) => r[0]);
  });
}
async function logs(page, type) { return page.evaluate((t) => window.__af1.log.filter((l) => !t || l.type === t), type); }
async function clearLog(page) { await page.evaluate(() => { window.__af1.log.length = 0; }); }
function active(page) { return page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName.toLowerCase()}${a.className && typeof a.className === 'string' ? '.' + a.className.split(' ').join('.') : ''}[${a.getAttribute('aria-label') || a.textContent?.slice(0, 30) || ''}]` : null; }); }
module.exports = { open, counts, viewIds, logs, clearLog, active, BASE };
