const { chromium } = require('playwright');
const path = require('path');
const SHOTS = '/tmp/dogfood/P1/shots';

async function open(url = 'http://127.0.0.1:5501/', opts = {}) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: opts.width ?? 1500, height: opts.height ?? 950 }, deviceScaleFactor: 1 });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(url).origin });
  const page = await context.newPage();
  const consoleMsgs = [];
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type()) || opts.allConsole) consoleMsgs.push(`[${m.type()}] ${m.text()}`);
  });
  page.on('pageerror', (e) => consoleMsgs.push(`[pageerror] ${e.message}\n${e.stack}`));
  await page.goto(url);
  await page.locator('.ssg-root').first().waitFor();
  await page.waitForTimeout(500);
  return { browser, context, page, consoleMsgs };
}

const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, name + '.png') });

// main grid の root
const root = (page, which = 'main') => page.locator(`[data-testid="orders-${which}"] .ssg-root`).first();

async function cellBox(page, rowKey, colKey, which = 'main') {
  const sel = `[data-testid="orders-${which}"] .ssg-body-row[data-row-key="${rowKey}"] [data-ssg-col-key="${colKey}"]`;
  // 見える所へ(ハンドルの scrollToCell。行と列の番号はハンドルで引く)
  await page.evaluate(({ rowKey, colKey, which }) => {
    const g = which === 'main' ? window.__app.main() : window.__app.modal();
    const r = g.getViewRowIndex(rowKey); const c = g.getColIndex(colKey);
    if (r != null && r >= 0 && c != null && c >= 0) g.scrollToCell(r, c);
  }, { rowKey, colKey, which });
  await page.waitForTimeout(80);
  const loc = page.locator(sel).first();
  await loc.waitFor({ timeout: 3000 });
  return loc.boundingBox();
}

async function clickCell(page, rowKey, colKey, opts = {}, which = 'main') {
  const b = await cellBox(page, rowKey, colKey, which);
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2, opts);
}

const ev = (page, fn, arg) => page.evaluate(fn, arg);
const appRows = (page) => page.evaluate(() => window.__app.rows());
const changes = (page, which = 'main') => page.evaluate((w) => {
  const g = w === 'main' ? window.__app.main() : window.__app.modal();
  const c = g.getChanges();
  return { rowCount: c.rowCount, cellCount: c.cellCount, addedCount: c.addedCount, removedCount: c.removedCount,
    rows: c.rows.map((r) => ({ key: r.rowKey, cols: r.columnKeys })), added: (c.added || []).map((a) => a.rowKey), removed: (c.removed || []).map((a) => a.rowKey) };
}, which);

async function dragRange(page, k1, c1, k2, c2, which = 'main', mods = []) {
  await cellBox(page, k1, c1, which);
  const box = async (k, c) => page.locator(`[data-testid="orders-${which}"] .ssg-body-row[data-row-key="${k}"] [data-ssg-col-key="${c}"]`).first().boundingBox();
  const a = await box(k1, c1); const b = await box(k2, c2);
  for (const m of mods) await page.keyboard.down(m);
  await page.mouse.move(a.x + 10, a.y + 10); await page.mouse.down();
  await page.mouse.move(b.x + 10, b.y + 10, { steps: 5 }); await page.mouse.up();
  for (const m of mods) await page.keyboard.up(m);
}

module.exports = { dragRange, open, shot, root, cellBox, clickCell, ev, appRows, changes, SHOTS };
