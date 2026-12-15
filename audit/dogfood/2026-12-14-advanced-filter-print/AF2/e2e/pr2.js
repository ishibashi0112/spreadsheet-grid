const { open, waitRows } = require('./lib');
const { printInit, toPdf } = require('./printlib');
const fs = require('fs');
const log = (...a) => console.log(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
(async () => {
  const { browser, page, logs } = await open('/', { init: printInit });
  const kill = setTimeout(() => { console.log('TIMEOUT'); process.exit(2); }, 280000);
  await waitRows(page);
  // P3: 8000 rows -> confirm
  await page.locator('[data-row-key="D-00003"] [data-ssg-col-key="amount"]').click();
  const res1 = page.evaluate(() => window.__af2.grid().print({ title: 'All deals' }));
  await page.waitForTimeout(800);
  const dlg = await page.evaluate(() => { const d = document.querySelector('dialog[open], [role="dialog"], [role="alertdialog"]'); const a = document.activeElement; return d && { tag: d.tagName, role: d.getAttribute('role'), label: d.getAttribute('aria-label') || d.getAttribute('aria-labelledby'), text: d.innerText, modal: d.matches(':modal'), cls: d.className, active: a && (a.textContent.trim() + ' <' + a.tagName + '>') }; });
  log('P3 confirm', dlg);
  await page.screenshot({ path: '../shots/50-P3-confirm.png' });
  await page.keyboard.press('Escape');
  log('P3 Esc result', await res1, 'active', await page.evaluate(() => document.activeElement.className + ' ' + (document.activeElement.getAttribute('aria-label') || '')), 'dialog still?', await page.evaluate(() => !!document.querySelector('dialog[open]')));
  // continue path with Enter on focused button
  const res2 = page.evaluate(() => window.__af2.grid().print({ title: 'All deals' }));
  await page.waitForTimeout(600);
  const t0 = Date.now();
  await page.getByRole('button', { name: 'Print', exact: true }).click();
  log('P3 continue result', await res2, 'ms', Date.now() - t0, 'calls', await page.evaluate(() => window.__printCalls.length));
  // second print() while asking -> cancelled
  const r3 = page.evaluate(() => window.__af2.grid().print());
  await page.waitForTimeout(400);
  const r4 = page.evaluate(() => window.__af2.grid().print());
  await page.waitForTimeout(400);
  const race = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r('pending'), 1000))]);
  log('P3 second print while asking: first', await race(r3), 'second', await race(r4), 'dialogs', await page.evaluate(() => document.querySelectorAll('dialog[open]').length));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  log('P3 after Esc: first', await race(r3), 'second', await race(r4));
  const html8000 = await page.evaluate(() => window.__printCalls[0].html);
  log('P3 html size MB', (html8000.length / 1e6).toFixed(2));
  // P2: 3791 rows filter A
  await page.evaluate(() => window.__af2.grid().applyState({ filters: { advancedFilter: { join: 'or', items: [ { columnKey: 'stage', filter: { kind: 'set', values: ['Negotiation'] } }, { columnKey: 'amount', filter: { kind: 'numberSet', condition: { mode: 'comparison', operator: '>=', value: 300000 }, set: null } } ] } } }));
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.__printCalls.length = 0; });
  const r5 = await page.evaluate(async () => { const t = performance.now(); const r = await window.__af2.grid().print({ title: 'Hot deals', orientation: 'landscape' }); return { r, ms: Math.round(performance.now() - t) }; });
  log('P2 landscape 3791', r5);
  const html = await page.evaluate(() => window.__printCalls[0].html);
  fs.writeFileSync('../shots/p2.html', html);
  log('P2 pdf A4 (format A4, CSS size ignored)', await toPdf(browser, html, 'p2'));
  log('P2 pdf preferCSSPageSize', await toPdf(browser, html, 'p2css', { preferCSSPageSize: true }));
  console.log(logs.filter((l) => !l.includes('React DevTools') && !l.includes('[HMR]')).join('\n'));
  clearTimeout(kill);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
