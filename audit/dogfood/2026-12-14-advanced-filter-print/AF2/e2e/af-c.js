const { open, waitRows } = require('./lib');
const { install } = require('./helpers');
const log = (...a) => console.log(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
(async () => {
  const { browser, page, logs } = await open('/');
  await waitRows(page);
  await install(page);
  const H = (fn, ...args) => page.evaluate(([fn, args]) => window.__h[fn](...args), [fn, args]);
  const st = () => page.evaluate(() => window.__af2.grid().getState().filters);
  const AF = { join: 'or', items: [ { columnKey: 'stage', filter: { kind: 'set', values: ['Negotiation'] } }, { columnKey: 'amount', filter: { kind: 'numberSet', condition: { mode: 'comparison', operator: '>=', value: 300000 }, set: null } } ] };
  const CF = { region: { kind: 'set', values: ['Japan'] } };
  const apply = (patch) => page.evaluate((p) => window.__af2.grid().applyState(p), patch);
  const evSince = async (n) => (await H('evs', n)).map((e) => e.type + ':' + Object.keys(e.payload).join(',') + (e.payload.advancedFilter ? '(af)' : ''));
  // E: chip bar Clear all vs panel Clear all
  let n = await H('ev');
  await apply({ filters: { advancedFilter: AF, columnFilters: CF } });
  await page.waitForTimeout(300);
  log('E0 both applied shown', (await H('shown')).length, 'events', await evSince(n), 'state keys', Object.keys(await st()));
  log('E0 chips', await page.evaluate(() => [...document.querySelectorAll('.ssg-filter-chip')].map((e) => e.textContent)));
  // panel clear all (column filters only)
  await page.getByRole('button', { name: 'Advanced filter', exact: true }).click();
  await page.waitForTimeout(400);
  const clearButtons = await page.locator('.ssg-toolpanel button', { hasText: 'Clear all' }).evaluateAll((els) => els.map((e) => e.className + ' disabled=' + e.disabled));
  log('E1 Clear all buttons in panel', clearButtons);
  n = await H('ev');
  await page.locator('.ssg-filter-manage-clear-all').click();
  await page.waitForTimeout(300);
  log('E1 after panel clear-all: state', await st(), 'events', await evSince(n));
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await apply({ filters: { advancedFilter: AF, columnFilters: CF } });
  await page.waitForTimeout(300);
  n = await H('ev');
  // chip bar clear all
  const chipBarClear = page.locator('.ssg-filter-chip-bar button', { hasText: 'Clear all' });
  log('E2 chip bar clear-all count', await chipBarClear.count(), await page.evaluate(() => { const b = [...document.querySelectorAll('button')].filter((x) => x.textContent.trim() === 'Clear all'); return b.map((x) => x.parentElement.className); }));
  await page.locator('button', { hasText: /^Clear all$/ }).first().click();
  await page.waitForTimeout(300);
  log('E2 after chipbar clear-all: state', await st(), 'events', await evSince(n));

  // F: applyState semantics
  n = await H('ev');
  await apply({ filters: { advancedFilter: AF } });
  await page.waitForTimeout(200);
  log('F1 af only ->', await st(), await evSince(n));
  n = await H('ev');
  await apply({ filters: { globalText: 'Pilot' } });
  await page.waitForTimeout(200);
  log('F2 globalText only (keep af) ->', Object.keys(await st()), (await st()).advancedFilter ? 'af kept' : 'af GONE', await evSince(n));
  n = await H('ev');
  await apply({ sort: [{ columnKey: 'amount', direction: 'asc' }] });
  await page.waitForTimeout(200);
  log('F3 sort only ->', (await st()).advancedFilter ? 'af kept' : 'af GONE', await evSince(n));
  n = await H('ev');
  await apply({ filters: { columnFilters: CF } });
  await page.waitForTimeout(200);
  log('F4 columnFilters only ->', await st(), await evSince(n));
  n = await H('ev');
  await apply({ filters: { advancedFilter: AF } });
  await apply({ filters: { advancedFilter: null } });
  await page.waitForTimeout(200);
  log('F5 null ->', await st(), await evSince(n));
  // apply same af twice -> events?
  await apply({ filters: { advancedFilter: AF } });
  await page.waitForTimeout(200);
  n = await H('ev');
  await apply({ filters: { advancedFilter: JSON.parse(JSON.stringify(AF)) } });
  await page.waitForTimeout(200);
  log('F6 same af again events', await evSince(n));
  // full getState roundtrip
  const saved = await page.evaluate(() => JSON.parse(JSON.stringify(window.__af2.grid().getState())));
  await apply({ filters: { advancedFilter: null, columnFilters: {}, globalText: '' } });
  await apply(saved);
  await page.waitForTimeout(200);
  log('F7 roundtrip equal', JSON.stringify((await st())) === JSON.stringify(saved.filters));
  // unknown column in af
  n = await H('ev');
  await apply({ filters: { advancedFilter: { join: 'and', items: [ { columnKey: 'nope', filter: { kind: 'text', value: 'x' } }, { columnKey: 'stage', filter: { kind: 'set', values: ['Closed won'] } } ] } } });
  await page.waitForTimeout(200);
  log('F8 unknown column ->', await st(), 'shown', (await H('shown')).length);
  // draft dropped when applyState changes advanced filter
  await page.getByRole('button', { name: 'Advanced filter', exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: '+ Condition', exact: true }).first().click();
  log('F9 draft dirty?', (await H('ui')).draft);
  await apply({ filters: { advancedFilter: AF } });
  await page.waitForTimeout(300);
  log('F9 after applyState: draft', (await H('ui')).draft, 'rows in builder', await page.locator('.ssg-advanced-filter-row').count());
  // applyState with only globalText while draft open -> draft kept?
  await page.getByRole('button', { name: '+ Condition', exact: true }).first().click();
  await apply({ filters: { globalText: 'Acme' } });
  await page.waitForTimeout(300);
  log('F10 after applyState(globalText) while draft: draft', (await H('ui')).draft, 'rows', await page.locator('.ssg-advanced-filter-row').count());
  log('F10 others text', await page.evaluate(() => { const e = document.querySelector('.ssg-advanced-filter-others'); return e && e.textContent; }), await page.evaluate(() => [...document.querySelectorAll('.ssg-advanced-filter p, .ssg-advanced-filter span')].map((e) => e.className + ':' + e.textContent).filter((t) => t.includes('also') )));
  await page.screenshot({ path: '../shots/30-F-others.png' });
  // conditions one row can't show: second condition
  await apply({ filters: { globalText: '', advancedFilter: { join: 'and', items: [ { columnKey: 'amount', filter: { kind: 'numberSet', condition: { mode: 'comparison', operator: '>=', value: 100000 }, set: { values: ['200000', '201000'] } } }, { columnKey: 'notes', filter: { kind: 'text', value: 'a', second: { join: 'or', condition: { mode: 'equals', value: '要フォロー' } } } }, { join: 'or', items: [ { join: 'and', items: [ { columnKey: 'region', filter: { kind: 'set', values: ['EMEA'] } } ] } ] } ] } } });
  await page.waitForTimeout(400);
  log('F11 unrepresentable shown', (await H('shown')).length, 'expected', (await H('expect', `r.amount != null && r.amount >= 100000 && ['200000','201000'].includes(String(r.amount)) && (r.notes.toLowerCase().includes('a') || r.notes === '要フォロー') && r.region === 'EMEA'`)).length);
  log('F11 builder', await page.evaluate(() => document.querySelector('.ssg-advanced-filter-items').innerText));
  await page.screenshot({ path: '../shots/31-F-unrepresentable.png' });
  // Add a condition and apply -> unrepresentable kept?
  await page.getByRole('button', { name: '+ Condition', exact: true }).first().click();
  const last = page.locator('.ssg-advanced-filter-row').last();
  await last.locator('select.ssg-advanced-filter-column').selectOption('probability');
  await last.locator('input').fill('10');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.waitForTimeout(300);
  log('F12 after apply with unrepresentable', JSON.stringify((await st()).advancedFilter));
  console.log('--- console');
  console.log(logs.filter((l) => !l.includes('React DevTools') && !l.includes('[HMR]')).join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
