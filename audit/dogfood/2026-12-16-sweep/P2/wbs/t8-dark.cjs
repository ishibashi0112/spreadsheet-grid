const { chromium } = require('playwright');
const { cell, grid, filterLogs } = require('./helpers.cjs');
(async () => {
  const base = process.argv[2] ?? 'http://localhost:3502';
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await context.addInitScript(() => { try { localStorage.setItem('theme', 'dark'); } catch {} });
  const page = await context.newPage();
  const logs = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.locator('.ssg-body-row').first().waitFor();
  await page.waitForTimeout(800);
  const colors = () => page.evaluate(() => {
    const cs = (sel) => { const el = document.querySelector(sel); if (!el) return null; const s = getComputedStyle(el); return [s.backgroundColor, s.color].join(' / '); };
    return {
      html: document.documentElement.className,
      root: cs('.ssg-root'), rootCls: document.querySelector('.ssg-root')?.className,
      header: cs('.ssg-header-cell'), cell: cs('.ssg-body-row[data-pane="center"] .ssg-body-cell'),
      filterInput: cs('[data-ssg-header-filter-key] input'), group: cs('.ssg-col-group-cell'), bar: cs('.ssg-bar--bottom'),
      deco: cs('.ssg-range-decoration'),
    };
  });
  console.log('dark initial', JSON.stringify(await colors(), null, 1));
  await page.screenshot({ path: 'shots/08-dark.png' });
  // calendar popover in dark
  await grid(page, (g) => g.revealRow('T0024', { columnKey: 'start' }));
  await page.waitForTimeout(200);
  await cell(page, 'T0024', 'start').dblclick();
  await page.locator('.ssg-date-editor-popover').waitFor();
  await page.waitForTimeout(300);
  console.log('calendar', await page.evaluate(() => { const el = document.querySelector('.ssg-date-editor-popover'); const s = getComputedStyle(el); const d = el.querySelector('.ssg-dp-day'); return [el.className, s.backgroundColor, s.color, d && getComputedStyle(d).color]; }));
  await page.screenshot({ path: 'shots/08-dark-calendar.png' });
  await page.keyboard.press('Escape');
  // owner search list in dark
  await grid(page, (g) => g.revealRow('T0003', { columnKey: 'owner' }));
  await page.waitForTimeout(200);
  await cell(page, 'T0003', 'owner').click();
  await page.keyboard.type('Le');
  await page.locator('[role="option"]').first().waitFor();
  await page.waitForTimeout(300);
  console.log('listbox', await page.evaluate(() => { const o = document.querySelector('[role="option"]'); const lb = o.closest('[role="listbox"]') ?? o.parentElement; const s = getComputedStyle(lb); return [lb.className, s.backgroundColor, getComputedStyle(o).color]; }));
  await page.screenshot({ path: 'shots/08-dark-list.png' });
  await page.keyboard.press('Escape');
  // toggle to light via button
  await page.getByTestId('theme').click();
  await page.waitForTimeout(500);
  console.log('after toggle', JSON.stringify(await colors()));
  await page.screenshot({ path: 'shots/08-light-after-toggle.png' });
  await page.getByTestId('theme').click();
  await page.waitForTimeout(500);
  console.log('toggle back', JSON.stringify(await colors()));
  console.log(filterLogs(logs).join('\n'));
  await browser.close();
})();
