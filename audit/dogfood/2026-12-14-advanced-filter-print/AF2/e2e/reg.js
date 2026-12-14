const { chromium } = require('playwright');
const fs = require('fs');
const out = {};
(async () => {
  const kill = setTimeout(() => { console.log('TIMEOUT'); fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1)); process.exit(2); }, 150000);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => { if (m.type() !== 'log') logs.push(`[${m.type()}] ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  await page.goto('http://localhost:3812/reg', { waitUntil: 'networkidle' });
  await page.waitForSelector('.ssg-body-row');
  const txt = (sel) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => e.innerText.replace(/\s+/g, ' ').trim()), sel);
  const classes = () => page.evaluate(() => { const m = {}; document.querySelectorAll('.ssg-root *, .ssg-root').forEach((e) => { for (const c of e.classList) m[c] = (m[c] || 0) + 1; for (const a of e.getAttributeNames()) if (a.startsWith('data-') || a.startsWith('aria-') || a === 'role') m['@' + a] = (m['@' + a] || 0) + 1; }); return m; });
  out.initialClasses = await classes();
  out.top = await txt('.ssg-bar--top');
  out.bottom = await txt('.ssg-bar--bottom');
  out.total = await txt('.ssg-total-row, [class*="total-row"]');
  out.headerFilterPlaceholders = await page.evaluate(() => [...document.querySelectorAll('[data-ssg-header-filter-key] input, [data-ssg-header-filter-key] button')].map((e) => e.placeholder || e.textContent));
  // Ctrl+P on cell
  await page.locator('.ssg-body-row [data-ssg-col-key="company"]').first().click();
  await page.evaluate(() => { window.__kd = []; window.addEventListener('keydown', (e) => { if (e.key === 'p') setTimeout(() => window.__kd.push(e.defaultPrevented), 0); }, true); window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
  await page.keyboard.press('Control+p');
  await page.waitForTimeout(300);
  out.ctrlP = await page.evaluate(() => [window.__kd, window.__printed || 0]);
  // column menu
  await page.keyboard.press('Alt+ArrowDown');
  await page.waitForTimeout(300);
  out.columnMenu = await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')].map((e) => e.textContent.trim()));
  await page.getByRole('menuitem', { name: 'Manage filters…' }).click();
  await page.waitForTimeout(800);
  out.toolPanel = await page.evaluate(() => { const p = document.querySelector('.ssg-toolpanel'); if (!p) return null; const b = p.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), text: p.innerText.replace(/\s+/g, ' '), active: document.activeElement && (document.activeElement.getAttribute('aria-label') || document.activeElement.textContent.slice(0, 30)) }; });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  // column filter popover region
  await page.locator('.ssg-body-row [data-ssg-col-key="region"]').first().click();
  await page.keyboard.press('Alt+ArrowDown');
  await page.waitForTimeout(300);
  await page.getByRole('menuitem', { name: 'Filter…' }).click();
  await page.waitForTimeout(800);
  out.regionPopover = await page.evaluate(() => { const p = document.querySelector('.ssg-filter-popover') || document.querySelector('.ssg-popover'); return p && p.innerText.replace(/\s+/g, ' '); });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  // header filter amount
  await page.locator('[data-ssg-header-filter-key="amount"] input').click();
  await page.keyboard.type('>300000', { delay: 20 });
  await page.waitForTimeout(800);
  out.afterHeaderFilter = { top: await txt('.ssg-bar--top'), chips: await txt('.ssg-filter-chip'), ev: await page.evaluate(() => (window.__ev || []).length), state: await page.evaluate(() => JSON.stringify(window.__ev && window.__ev[window.__ev.length - 1])) };
  // context menu
  await page.locator('.ssg-body-row [data-ssg-col-key="company"]').nth(1).click({ button: 'right' });
  await page.waitForTimeout(400);
  out.contextMenu = await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"]')].map((e) => e.textContent.trim()));
  await page.keyboard.press('Escape');
  out.finalClasses = await classes();
  out.logs = logs;
  fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
  await browser.close();
  clearTimeout(kill);
})();
