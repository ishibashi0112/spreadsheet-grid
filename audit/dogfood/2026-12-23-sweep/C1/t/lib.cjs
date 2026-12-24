const { chromium } = require('playwright');
exports.open = async (opt = {}) => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: opt.viewport ?? { width: 1400, height: 900 }, deviceScaleFactor: 1, ...(opt.context ?? {}) });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const page = await context.newPage();
  const logs = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text().slice(0, 600)}`); });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.stack?.slice(0, 900)}`));
  await page.goto((opt.base ?? process.env.BASE ?? 'http://localhost:5621') + (opt.path ?? '/'));
  await page.waitForSelector('.ssg-body-cell');
  await page.waitForTimeout(500);
  const g = {
    browser, context, page, logs,
    rows: () => page.evaluate(() => window.__app.rows),
    row: (id) => page.evaluate((id) => window.__app.rows.find((r) => r.id === id), id),
    changes: () => page.evaluate(() => window.__app.grid.current.getChanges()),
    cell: (id, col) => page.locator(`.ssg-body-row[data-row-key="${id}"] [data-ssg-col-key="${col}"]`).first(),
    tool: (name, input) => page.evaluate(([n, i]) => window.__app.agentTools.execute('deals_' + n, i), [name, input]),
    focus: async (id, col) => {
      await page.evaluate(([id, col]) => { const h = window.__app.grid.current; h.selectCell(h.getViewRowIndex(id), h.getColIndex(col), { scrollIntoView: true }); h.focus(); }, [id, col]);
      await page.waitForTimeout(80);
    },
    range: async (id1, c1, id2, c2) => {
      await page.evaluate(([a, b, c, d]) => { const h = window.__app.grid.current; h.selectRange({ start: { row: h.getViewRowIndex(a), col: h.getColIndex(b) }, end: { row: h.getViewRowIndex(c), col: h.getColIndex(d) } }, { scrollIntoView: true }); h.focus(); }, [id1, c1, id2, c2]);
      await page.waitForTimeout(80);
    },
    clip: (t) => page.evaluate((t) => navigator.clipboard.writeText(t), t),
    readClip: () => page.evaluate(() => navigator.clipboard.readText()),
    key: async (k, n = 1) => { for (let i = 0; i < n; i++) await page.keyboard.press(k); await page.waitForTimeout(90); },
    shot: (n) => page.screenshot({ path: `/tmp/sweep/apps/C1/shots/${n}.png` }),
    events: (type) => page.evaluate((t) => window.__app.events.filter((e) => e.type === t).map((e) => e.data), type),
    wait: (ms) => page.waitForTimeout(ms),
  };
  return g;
};
let fails = 0;
exports.ok = (name, cond, info) => { if (!cond) fails++; console.log(cond ? 'ok  ' : 'NG  ', name, cond ? '' : JSON.stringify(info)?.slice(0, 700)); };
exports.done = async (g) => { console.log('--- logs', g.logs.length); [...new Set(g.logs)].slice(0, 12).forEach((l) => console.log(l)); await g.browser.close(); console.log('fails', fails); };
