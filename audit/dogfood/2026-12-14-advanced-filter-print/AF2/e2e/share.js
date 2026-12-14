const { open, waitRows } = require('./lib');
const { install } = require('./helpers');
const log = (...a) => console.log(...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
const chk = (page, src) => page.evaluate((src) => { const s = window.__h.shown(); const e = window.__h.expect(src); return { shown: s.length, expected: e.length, same: window.__h.same(s, e) }; }, src);
(async () => {
  const kill = setTimeout(() => { console.log('TIMEOUT'); process.exit(2); }, 200000);
  // 1 preset
  let { browser, page, logs } = await open('/?preset=hot');
  await waitRows(page);
  await install(page);
  await page.waitForTimeout(500);
  log('S1 preset', await chk(page, `r.stage === 'Negotiation' || (r.amount != null && r.amount >= 400000)`), 'events', await page.evaluate(() => window.__af2.events.map((e) => e.type)), 'sort', await page.evaluate(() => window.__af2.grid().getState().sort));
  log('S1 first rows amounts', await page.evaluate(() => window.__af2.grid().getExportData({ includeRowKeys: true }).rows.slice(0, 3)));
  log('S1 ui', await page.evaluate(() => window.__h.ui()));
  // builder shows preset?
  await page.getByRole('button', { name: 'Advanced filter', exact: true }).click();
  await page.waitForSelector('.ssg-advanced-filter');
  log('S1 builder rows', await page.evaluate(() => [...document.querySelectorAll('.ssg-advanced-filter-row')].map((r) => [...r.querySelectorAll('select')].map((s) => s.options[s.selectedIndex].text).join('/') + ' ' + [...r.querySelectorAll('input')].map((i) => i.value).join(',') + ' ' + [...r.querySelectorAll('[aria-pressed="true"]')].map((b) => b.textContent).join(','))), 'draft', await page.evaluate(() => window.__h.ui().draft));
  await page.keyboard.press('Escape');
  // 2 build a view & share
  await page.evaluate(() => window.__af2.grid().applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'region', filter: { kind: 'set', values: ['日本', 'Japan'] } }, { join: 'or', items: [{ columnKey: 'owner', filter: { kind: 'select', value: '佐藤 花子' } }, { columnKey: 'notes', filter: { kind: 'text', value: '見積' } }] }] }, columnFilters: {}, globalText: '2026' } }));
  await page.waitForTimeout(500);
  const EXP = `r.region === 'Japan' && (r.owner === '佐藤 花子' || (r.notes||'').includes('見積')) && Object.values(r).some((v) => String(v ?? '').includes('2026'))`;
  log('S2 view', await chk(page, EXP), 'filters', await page.evaluate(() => window.__af2.grid().getState().filters));
  await page.getByRole('button', { name: 'Share view' }).click();
  await page.waitForTimeout(800);
  const url = page.url();
  log('S2 url', url.slice(0, 120), 'len', url.length, 'toast', await page.evaluate(() => document.body.innerText.match(/Link copied|http[^\s]+/)?.[0]?.slice(0, 60)));
  const before = await page.evaluate(() => window.__af2.grid().getState().filters);
  await browser.close();
  // 3 open shared link in a fresh browser
  ({ browser, page, logs } = await open(url.replace('http://localhost:3812', '')));
  await waitRows(page);
  await install(page);
  await page.waitForTimeout(600);
  const after = await page.evaluate(() => window.__af2.grid().getState().filters);
  log('S3 shared open', await chk(page, EXP), 'same filters', JSON.stringify(before) === JSON.stringify(after), 'events', await page.evaluate(() => window.__af2.events.map((e) => e.type)));
  log('S3 ui', await page.evaluate(() => window.__h.ui()));
  if (JSON.stringify(before) !== JSON.stringify(after)) log('before', before, 'after', after);
  log('S3 logs', logs.filter((l) => !l.includes('[HMR]') && !l.includes('Download the React')).slice(0, 6));
  await browser.close();
  // 4 old link with removed column + broken link
  const old = Buffer.from(JSON.stringify({ a: { join: 'or', items: [{ columnKey: 'segment', filter: { kind: 'set', values: ['SMB'] } }, { columnKey: 'stage', filter: { kind: 'set', values: ['Proposal'] } }] }, c: {}, g: '' })).toString('base64url');
  ({ browser, page, logs } = await open('/?view=' + old));
  await waitRows(page);
  await install(page);
  await page.waitForTimeout(500);
  log('S4 old link', await chk(page, `r.stage === 'Proposal'`), 'af', await page.evaluate(() => window.__af2.grid().getState().filters.advancedFilter), 'ui', await page.evaluate(() => window.__h.ui().chips));
  log('S4 logs', logs.filter((l) => !l.includes('[HMR]') && !l.includes('Download the React')).map((l) => l.slice(0, 300)));
  // all conditions on removed columns
  await browser.close();
  const old2 = Buffer.from(JSON.stringify({ a: { join: 'or', items: [{ columnKey: 'segment', filter: { kind: 'set', values: ['SMB'] } }] }, c: {}, g: '' })).toString('base64url');
  ({ browser, page, logs } = await open('/?view=' + old2));
  await waitRows(page);
  await install(page);
  await page.waitForTimeout(500);
  log('S5 all-removed link', await page.evaluate(() => window.__h.shown().length), 'af', await page.evaluate(() => window.__af2.grid().getState().filters.advancedFilter), 'chips', await page.evaluate(() => window.__h.ui().chips), 'events', await page.evaluate(() => window.__af2.events.map((e) => e.type)));
  await browser.close();
  clearTimeout(kill);
})();
