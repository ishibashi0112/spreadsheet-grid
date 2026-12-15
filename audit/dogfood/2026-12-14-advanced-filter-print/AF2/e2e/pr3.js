const { open, waitRows } = require('./lib');
const { printInit, toPdf } = require('./printlib');
const fs = require('fs');
const log = (...a) => console.log(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
(async () => {
  const { browser, page, logs } = await open('/', { init: printInit });
  const kill = setTimeout(() => { console.log('TIMEOUT'); process.exit(2); }, 280000);
  await waitRows(page);
  const act = () => page.evaluate(() => { const a = document.activeElement; return a && ((a.getAttribute('aria-label') || a.textContent.trim().slice(0, 30)) + ' <' + a.tagName + '.' + String(a.className).slice(0, 40) + '>'); });
  const lastCall = () => page.evaluate(() => window.__printCalls.length);
  const ctx = await browser.newContext(); const p2 = await ctx.newPage();
  const tableInfo = async (h) => { await p2.setContent(h); return p2.evaluate(() => ({ summary: (document.querySelector('.ssg-print-summary') || {}).textContent, title: (document.querySelector('.ssg-print-title') || {}).textContent, head: [...document.querySelectorAll('thead tr')].map((r) => [...r.cells].map((c) => c.textContent).join('|')), body: [...document.querySelectorAll('tbody tr')].map((r) => [...r.cells].map((c) => c.textContent).join('|')) })); };
  let html;
  // P9: Ctrl+P inside the grid, with editing
  await page.evaluate(() => window.__af2.grid().applyState({ filters: { advancedFilter: { join: 'and', items: [ { columnKey: 'region', filter: { kind: 'set', values: ['LATAM'] } }, { columnKey: 'probability', filter: { kind: 'number', raw: '>= 90', parsed: { mode: 'comparison', operator: '>=', value: 90 } } }, { columnKey: 'closeDate', filter: { kind: 'dateSet', condition: { mode: 'range', from: '2026-03-01', to: '2026-03-31' }, set: null } } ] } } }));
  await page.waitForTimeout(400);
  const firstKey = await page.evaluate(() => window.__af2.grid().getExportData({ includeRowKeys: true }).rowKeys[0]);
  const cell = page.locator(`[data-row-key="${firstKey}"] [data-ssg-col-key="notes"]`);
  await cell.click();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Printed from editor', { delay: 20 });
  log('P9 editing active', await act());
  await page.evaluate(() => { window.__kd = []; window.addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'p') setTimeout(() => window.__kd.push({ ctrl: e.ctrlKey, meta: e.metaKey, prevented: e.defaultPrevented }), 0); }, true); });
  const c0 = await lastCall();
  await page.keyboard.press('Control+p');
  await page.waitForTimeout(800);
  html = await page.evaluate(() => window.__printCalls.at(-1).html);
  log('P9 Ctrl+P in editor: calls', (await lastCall()) - c0, 'kd', await page.evaluate(() => window.__kd), 'cell value now', await page.evaluate((k) => window.__af2.rows().find((r) => r.id === k).notes, firstKey), 'active after', await act());
  const t9 = await tableInfo(html);
  log('P9 first printed row', t9.body[0], 'summary', t9.summary);
  log('P9 frames', await page.evaluate(() => window.__frames.slice(-2)));
  // Ctrl+P in grid (not editing)
  await cell.click();
  const c1 = await lastCall();
  await page.keyboard.press('Control+p');
  await page.waitForTimeout(800);
  log('P9b Ctrl+P on cell: calls', (await lastCall()) - c1, 'kd', await page.evaluate(() => window.__kd.slice(-1)), 'active', await act(), 'frames', await page.evaluate(() => window.__frames.slice(-1)));
  // Ctrl+Shift+P
  const c2 = await lastCall();
  await page.keyboard.press('Control+Shift+P');
  await page.waitForTimeout(400);
  log('P9c Ctrl+Shift+P: calls', (await lastCall()) - c2, 'kd', await page.evaluate(() => window.__kd.slice(-1)));
  // Ctrl+P outside the grid (on Share view button)
  await page.getByRole('button', { name: 'Share view' }).focus();
  const c3 = await lastCall();
  await page.keyboard.press('Control+p');
  await page.waitForTimeout(400);
  log('P9d Ctrl+P outside: calls', (await lastCall()) - c3, 'kd', await page.evaluate(() => window.__kd.slice(-1)));
  // Ctrl+P inside builder (tool panel portal) -> ?
  await page.getByRole('button', { name: 'Advanced filter', exact: true }).click();
  await page.waitForTimeout(300);
  const c4 = await lastCall();
  await page.keyboard.press('Control+p');
  await page.waitForTimeout(400);
  log('P9e Ctrl+P in builder (tool panel): calls', (await lastCall()) - c4, 'kd', await page.evaluate(() => window.__kd.slice(-1)), 'active', await act());
  await page.keyboard.press('Escape');
  // header filter input
  await page.locator('[data-ssg-header-filter-key="company"] input').click();
  const c5 = await lastCall();
  await page.keyboard.press('Control+p');
  await page.waitForTimeout(400);
  log('P9f Ctrl+P in header filter field: calls', (await lastCall()) - c5, 'kd', await page.evaluate(() => window.__kd.slice(-1)));
  // global search box
  await page.getByPlaceholder('Filter all columns').click();
  const c6 = await lastCall();
  await page.keyboard.press('Control+p');
  await page.waitForTimeout(400);
  log('P9g Ctrl+P in top bar search: calls', (await lastCall()) - c6, 'kd', await page.evaluate(() => window.__kd.slice(-1)));
  // P10 dark
  await page.getByRole('button', { name: 'Dark' }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: '../shots/52-dark.png' });
  const c7 = await lastCall();
  await page.evaluate(() => window.__af2.grid().print({ title: 'Dark print' }));
  html = await page.evaluate(() => window.__printCalls.at(-1).html);
  log('P10 dark print: body bg', /background: #ffffff/.test(html), 'calls', (await lastCall()) - c7);
  log('P10 pdf', await toPdf(browser, html, 'p10'));
  await ctx.close();
  console.log(logs.filter((l) => !l.includes('React DevTools') && !l.includes('[HMR]')).join('\n'));
  clearTimeout(kill);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
