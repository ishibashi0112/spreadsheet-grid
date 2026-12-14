const { chromium } = require('playwright');
const { install } = require('./helpers');
const { waitRows } = require('./lib');
const log = (...a) => console.log(...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
(async () => {
  const kill = setTimeout(() => { console.log('TIMEOUT'); process.exit(2); }, 200000);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  await ctx.addInitScript(() => { window.__af2NoRandomFail = true; });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  await page.goto('http://localhost:3812/', { waitUntil: 'networkidle' });
  await waitRows(page);
  await install(page);
  log('media', await page.evaluate(() => ({ coarse: matchMedia('(pointer: coarse)').matches, hoverNone: matchMedia('(hover: none)').matches, sw: document.documentElement.scrollWidth, iw: innerWidth })));
  await page.screenshot({ path: '../shots/60-mobile-home.png' });
  // open builder via tap
  await page.getByRole('button', { name: 'Advanced filter', exact: true }).tap();
  await page.waitForSelector('.ssg-advanced-filter');
  await page.waitForTimeout(400);
  const rects = () => page.evaluate(() => {
    const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom), w: Math.round(b.width), sw: e.scrollWidth, cw: e.clientWidth }; };
    const overflowing = [...document.querySelectorAll('.ssg-toolpanel *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > innerWidth + 0.5 || b.left < -0.5); }).slice(0, 8).map((e) => e.tagName + '.' + (e.className || '').toString().slice(0, 40) + ' ' + Math.round(e.getBoundingClientRect().left) + '-' + Math.round(e.getBoundingClientRect().right));
    return { panel: r('.ssg-toolpanel'), builder: r('.ssg-advanced-filter'), docSW: document.documentElement.scrollWidth, overflowing };
  });
  log('B0 rects', await rects());
  await page.screenshot({ path: '../shots/61-mobile-builder.png' });
  await page.locator('.ssg-advanced-filter-top select').selectOption('or');
  await page.getByRole('button', { name: '+ Condition' }).first().tap();
  await page.locator('.ssg-advanced-filter-row').nth(0).locator('select.ssg-advanced-filter-column').selectOption('stage');
  await page.locator('.ssg-advanced-filter-row').nth(0).getByRole('button', { name: 'Negotiation' }).tap();
  await page.getByRole('button', { name: '+ Condition' }).first().tap();
  await page.locator('.ssg-advanced-filter-row').nth(1).locator('select.ssg-advanced-filter-column').selectOption('amount');
  await page.locator('.ssg-advanced-filter-row').nth(1).locator('input').tap();
  await page.keyboard.type('300,000', { delay: 20 });
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: '+ Group' }).first().tap().catch((e) => log('group tap err', e.message.slice(0, 80)));
  await page.waitForTimeout(300);
  log('B1 rects', await rects());
  const rows = await page.evaluate(() => [...document.querySelectorAll('.ssg-advanced-filter-row')].map((row) => {
    const b = row.getBoundingClientRect();
    const x = row.querySelector('button[aria-label*="Remove"], .ssg-advanced-filter-remove');
    const xb = x && x.getBoundingClientRect();
    const sels = [...row.querySelectorAll('select')].map((s) => { const sb = s.getBoundingClientRect(); return { w: Math.round(sb.width), text: s.options[s.selectedIndex] && s.options[s.selectedIndex].text, sw: s.scrollWidth }; });
    return { l: Math.round(b.left), r: Math.round(b.right), h: Math.round(b.height), x: xb && { l: Math.round(xb.left), t: Math.round(xb.top - b.top), w: Math.round(xb.width), h: Math.round(xb.height), label: x.getAttribute('aria-label') }, sels };
  }));
  log('B1 rows', rows);
  await page.screenshot({ path: '../shots/62-mobile-builder-rows.png' });
  await page.locator('.ssg-toolpanel').screenshot({ path: '../shots/62b-mobile-panel.png' }).catch((e) => log('panel shot err', e.message.slice(0, 80)));
  // remove the empty group (if any) via tap on its remove
  const groupCount = await page.locator('.ssg-advanced-filter-group').count();
  log('groups', groupCount);
  if (groupCount > 0) {
    const gx = page.locator('.ssg-advanced-filter-group').last().getByRole('button', { name: /Remove/ }).first();
    if (await gx.count()) await gx.tap();
  }
  await page.waitForTimeout(200);
  const ev0 = await page.evaluate(() => window.__h.ev());
  await page.getByRole('button', { name: 'Apply' }).tap();
  await page.waitForTimeout(600);
  log('B2 applied', await page.evaluate(() => { const s = window.__h.shown(); const e = window.__h.expect(`r.stage === 'Negotiation' || (r.amount != null && r.amount >= 300000)`); return { shown: s.length, expected: e.length, same: window.__h.same(s, e) }; }), 'events', (await page.evaluate(() => window.__h.ev())) - ev0);
  log('B2 ui', await page.evaluate(() => window.__h.ui()));
  // close panel
  const close = page.getByRole('button', { name: 'Close', exact: true });
  if (await close.count()) await close.first().tap();
  await page.waitForTimeout(400);
  await page.screenshot({ path: '../shots/63-mobile-applied.png' });
  log('B3 chips', await page.evaluate(() => [...document.querySelectorAll('.ssg-filter-chip')].map((c) => { const b = c.getBoundingClientRect(); return { text: c.textContent.trim(), l: Math.round(b.left), r: Math.round(b.right), w: Math.round(b.width), sw: c.scrollWidth, cw: c.clientWidth }; })), 'docSW', await page.evaluate(() => document.documentElement.scrollWidth));
  // tap chip -> opens builder?
  const chip = page.locator('.ssg-filter-chip').filter({ hasText: 'Advanced' }).first();
  if (await chip.count()) {
    const btn = chip.locator('button').first();
    await btn.tap();
    await page.waitForTimeout(500);
    log('B4 chip tap opened builder', await page.locator('.ssg-advanced-filter').count(), await page.evaluate(() => window.__h.ui().active));
    const close2 = page.getByRole('button', { name: 'Close', exact: true });
    if (await close2.count()) await close2.first().tap();
    await page.waitForTimeout(300);
  }
  // top bar "Filter: ..." chip
  const topBtn = page.locator('.ssg-bar--top button').filter({ hasText: 'Filter' }).first();
  log('top bar button count', await topBtn.count(), await page.evaluate(() => { const t = document.querySelector('.ssg-bar--top'); return t && t.innerText.replace(/\s+/g, ' '); }));
  if (await topBtn.count()) { await topBtn.tap(); await page.waitForTimeout(500); log('B5 top chip opened builder', await page.locator('.ssg-advanced-filter').count(), await page.evaluate(() => { const t = document.querySelector('.ssg-toolpanel [role="tab"][aria-selected="true"]'); return t && t.textContent; })); await page.screenshot({ path: '../shots/64-mobile-topchip.png' }); const c3 = page.getByRole('button', { name: 'Close', exact: true }); if (await c3.count()) await c3.first().tap(); await page.waitForTimeout(300); }
  // confirm dialog on mobile: clear filters first so 8000 rows
  await page.evaluate(() => window.__af2.grid().applyState({ filters: { advancedFilter: null } }));
  await page.waitForTimeout(400);
  const pr = page.evaluate(() => window.__af2.grid().print().then((r) => (window.__pr = r)));
  await page.waitForSelector('dialog.ssg-print-confirm', { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(300);
  log('C1 dialog', await page.evaluate(() => { const d = document.querySelector('dialog.ssg-print-confirm'); if (!d) return null; const b = d.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), w: Math.round(b.width), text: d.innerText.replace(/\s+/g, ' ') }; }));
  await page.screenshot({ path: '../shots/65-mobile-confirm.png' });
  await page.getByRole('button', { name: 'Cancel' }).tap();
  log('C2 result', await pr);
  // header filter on mobile: does header row exist and is it usable by tap
  log('H header filter inputs', await page.locator('[data-ssg-header-filter-key] input').count());
  log('logs', logs.filter((l) => !l.includes('[HMR]') && !l.includes('Download the React')).slice(0, 10));
  await browser.close();
  clearTimeout(kill);
})();
