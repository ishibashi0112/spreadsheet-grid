const { open, waitRows } = require('./lib');
const { printInit } = require('./printlib');
const log = (...a) => console.log(...a);
(async () => {
  const kill = setTimeout(() => { console.log('TIMEOUT'); process.exit(2); }, 240000);
  // tooMany
  let { browser, page, logs } = await open('/?n=60000', { init: printInit });
  await waitRows(page);
  log('rows', await page.evaluate(() => window.__af2.rows().length));
  const r = await page.evaluate(() => window.__af2.grid().print());
  log('T1 print() result', JSON.stringify(r));
  await page.waitForTimeout(300);
  log('T1 notice', await page.evaluate(() => [...document.querySelectorAll('[class*="notice"], [role="status"], [role="alert"]')].map((e) => e.className + ' :: ' + e.textContent).filter((t) => t.trim().length > 3)));
  await page.screenshot({ path: '../shots/53-tooMany.png' });
  // Ctrl+P on a cell at 60000 rows
  await page.locator('[data-row-key="D-00003"] [data-ssg-col-key="company"]').click();
  await page.evaluate(() => { window.__kd = []; window.addEventListener('keydown', (e) => { if (e.key === 'p' || e.key === 'P') setTimeout(() => window.__kd.push({ prevented: e.defaultPrevented }), 0); }, true); });
  await page.keyboard.press('Control+p');
  await page.waitForTimeout(500);
  log('T2 Ctrl+P 60000 kd', JSON.stringify(await page.evaluate(() => window.__kd)), 'calls', await page.evaluate(() => window.__printCalls.length), 'last-print', await page.getByTestId('last-print').textContent().catch(() => '-'));
  log('T2 notice', await page.evaluate(() => [...document.querySelectorAll('[class*="notice"]')].map((e) => e.className + ' :: ' + e.textContent)));
  // containment check of header filter / tool panel / search
  const contain = await page.evaluate(() => {
    const root = document.querySelector('.ssg-root');
    const hf = document.querySelector('[data-ssg-header-filter-key="company"] input');
    const search = [...document.querySelectorAll('input')].find((i) => i.placeholder === 'Filter all columns');
    return { hfInRoot: !!(root && hf && root.contains(hf)), searchInRoot: !!(root && search && root.contains(search)), rootCls: root && root.className };
  });
  log('containment', JSON.stringify(contain));
  await page.getByRole('button', { name: 'Advanced filter', exact: true }).click();
  await page.waitForTimeout(500);
  log('toolpanel in root', await page.evaluate(() => { const root = document.querySelector('.ssg-root'); const sel = document.querySelector('.ssg-advanced-filter-column, .ssg-advanced-filter'); return { found: !!sel, inRoot: !!(root && sel && root.contains(sel)), dialog: sel && sel.closest('[role="dialog"]') && sel.closest('[role="dialog"]').className }; }));
  log('logs', logs.filter((l) => !l.includes('[HMR]') && !l.includes('Download the React')).slice(0, 10));
  await browser.close();

  // Mac
  const macUA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const macInit = () => {
    Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'MacIntel', configurable: true });
    try { Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => ({ platform: 'macOS', mobile: false, brands: [] }), configurable: true }); } catch {}
  };
  ({ browser, page, logs } = await open('/', { init: () => {}, context: { userAgent: macUA } }));
  await browser.close();
  const { chromium } = require('playwright');
  const b2 = await chromium.launch();
  const ctx = await b2.newContext({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: 1, userAgent: macUA });
  await ctx.addInitScript(macInit);
  await ctx.addInitScript(printInit);
  await ctx.addInitScript(() => { window.__af2NoRandomFail = true; });
  const p = await ctx.newPage();
  const mlogs = [];
  p.on('console', (m) => mlogs.push(`[${m.type()}] ${m.text()}`));
  await p.goto('http://localhost:3812/', { waitUntil: 'networkidle' });
  await waitRows(p);
  log('M platform', await p.evaluate(() => [navigator.platform, navigator.userAgent.slice(0, 40)]));
  await p.locator('[data-row-key="D-00003"] [data-ssg-col-key="company"]').click();
  await p.evaluate(() => { window.__kd = []; window.addEventListener('keydown', (e) => { if (e.key === 'p' || e.key === 'P') setTimeout(() => window.__kd.push({ ctrl: e.ctrlKey, meta: e.metaKey, prevented: e.defaultPrevented }), 0); }, true); });
  const calls = () => p.evaluate(() => window.__printCalls.length);
  const c0 = await calls();
  // 8000 rows -> confirm dialog will appear. Use filter first to reduce
  await p.evaluate(() => window.__af2.grid().applyState({ filters: { globalText: 'Pilot' } }));
  await p.waitForTimeout(500);
  await p.locator('.ssg-body-row [data-ssg-col-key="company"]').first().click();
  await p.keyboard.press('Meta+p');
  await p.waitForTimeout(1500);
  log('M1 ⌘P calls', (await calls()) - c0, 'kd', JSON.stringify(await p.evaluate(() => window.__kd)), 'last', await p.getByTestId('last-print').textContent().catch(() => '-'));
  const c1 = await calls();
  await p.locator('.ssg-body-row [data-ssg-col-key="company"]').first().click();
  await p.keyboard.press('Control+p');
  await p.waitForTimeout(1000);
  log('M2 Ctrl+P on Mac calls', (await calls()) - c1, 'kd', JSON.stringify(await p.evaluate(() => window.__kd.slice(-1))));
  // editor + ⌘P
  await p.locator('.ssg-body-row [data-ssg-col-key="notes"]').first().dblclick();
  await p.keyboard.press('Meta+a');
  await p.keyboard.type('mac edit');
  const c2 = await calls();
  await p.keyboard.press('Meta+p');
  await p.waitForTimeout(1500);
  log('M3 ⌘P in editor calls', (await calls()) - c2, 'first notes', await p.evaluate(() => window.__af2.rows().find((r) => r.notes === 'mac edit') ? 'committed' : 'not committed'));
  // tool panel labels with Mac (any ⌘ hints?)
  const html = await p.evaluate(() => document.body.innerText);
  log('M ⌘ in text', /⌘/.test(html), 'Ctrl in text', /Ctrl/.test(html));
  // Mac: ⌘+click multi? not enabled. Check column menu Alt+ArrowDown on Mac
  await p.locator('.ssg-body-row [data-ssg-col-key="company"]').first().click();
  await p.keyboard.press('Alt+ArrowDown');
  await p.waitForTimeout(400);
  log('M column menu items', await p.evaluate(() => [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')].map((e) => e.textContent.trim() + (e.getAttribute('aria-keyshortcuts') ? ' [' + e.getAttribute('aria-keyshortcuts') + ']' : ''))));
  await p.keyboard.press('Escape');
  log('M logs', mlogs.filter((l) => !l.includes('[HMR]') && !l.includes('Download the React')).slice(0, 10));
  await b2.close();
  clearTimeout(kill);
})();
