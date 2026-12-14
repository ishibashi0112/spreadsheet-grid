const { open, waitRows } = require('./lib');
const { printInit, toPdf } = require('./printlib');
const fs = require('fs');
const log = (...a) => console.log(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
(async () => {
  const { browser, page, logs } = await open('/', { init: printInit });
  const kill = setTimeout(() => { console.log('TIMEOUT'); process.exit(2); }, 170000);
  await waitRows(page);
  const SMALL = { join: 'and', items: [ { columnKey: 'region', filter: { kind: 'set', values: ['EMEA'] } }, { columnKey: 'stage', filter: { kind: 'set', values: ['Negotiation', 'Closed won'] } }, { columnKey: 'amount', filter: { kind: 'numberSet', condition: { mode: 'comparison', operator: '>=', value: 400000 }, set: null } } ] };
  await page.evaluate((af) => window.__af2.grid().applyState({ filters: { advancedFilter: af, columnFilters: { notes: { kind: 'text', value: 'a' } }, globalText: '2026' } }), SMALL);
  await page.waitForTimeout(500);
  const shown = await page.evaluate(() => window.__af2.grid().getExportData({ includeRowKeys: true }).rowKeys);
  log('P1 shown', shown.length);
  // print via the app menu
  await page.getByRole('button', { name: 'Print ▾' }).click();
  await page.getByRole('menuitem', { name: 'All deals in view' }).click();
  await page.waitForTimeout(1500);
  const calls = await page.evaluate(() => window.__printCalls.map((c) => ({ t: c.t, len: c.html && c.html.length, err: c.err })));
  log('P1 print calls', calls, 'frames', await page.evaluate(() => window.__frames), 'last print', await page.getByTestId('last-print').textContent());
  const html = await page.evaluate(() => window.__printCalls[0] && window.__printCalls[0].html);
  fs.writeFileSync('../shots/p1.html', html || '');
  // inspect contents
  const ctx = await browser.newContext(); const p2 = await ctx.newPage(); await p2.setContent(html);
  const info = await p2.evaluate(() => {
    const t = document.querySelector('table');
    const body = [...t.querySelectorAll('tbody tr')];
    return {
      title: document.title, h: [...document.querySelectorAll('h1,h2,p,div')].slice(0, 4).map((e) => e.textContent.slice(0, 200)),
      head: [...t.querySelectorAll('thead tr')].map((r) => [...r.cells].map((c) => c.textContent).join(' | ')),
      first: body.slice(0, 3).map((r) => [...r.cells].map((c) => c.textContent).join(' | ')),
      last: body.slice(-2).map((r) => [...r.cells].map((c) => c.textContent).join(' | ')),
      rows: body.length, tfoot: t.tFoot && t.tFoot.textContent,
      ids: body.map((r) => r.cells[0] && r.cells[0].textContent),
      styleLen: [...document.querySelectorAll('style')].map((s) => s.textContent.length), lang: document.documentElement.lang,
    };
  });
  await ctx.close();
  log('P1 html info', { ...info, ids: undefined });
  const idsSet = new Set(info.ids);
  log('P1 ids match', shown.every((k) => idsSet.has(k)), 'printed data rows', info.ids.filter((x) => /^D-/.test(x)).length);
  log('P1 pdf', await toPdf(browser, html, 'p1'));
  console.log(logs.filter((l) => !l.includes('React DevTools') && !l.includes('[HMR]')).join('\n'));
  clearTimeout(kill);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
