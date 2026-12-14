const { open, waitRows } = require('./lib');
const { install } = require('./helpers');
const out = [];
const log = (...a) => { const s = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); out.push(s); console.log(s); };
(async () => {
  const { browser, page, logs } = await open('/');
  await waitRows(page);
  await install(page);
  const H = (fn, ...args) => page.evaluate(([fn, args]) => window.__h[fn](...args), [fn, args]);
  const check = async (label, predSrc) => {
    const r = await page.evaluate((src) => { const s = window.__h.shown(); const e = window.__h.expect(src); return { shown: s.length, expected: e.length, same: window.__h.same(s, e) }; }, predSrc);
    log(label, r);
    return r;
  };
  const EXPECT_A = `r.stage === 'Negotiation' || (r.amount != null && r.amount >= 300000)`;

  // --- A: any-of with mouse + typing
  let ev0 = await H('ev');
  await page.getByRole('button', { name: 'Advanced filter', exact: true }).click();
  await page.waitForSelector('.ssg-advanced-filter');
  log('A0 ui', await H('ui'));
  await page.locator('.ssg-advanced-filter-top select').selectOption('or');
  await page.getByRole('button', { name: '+ Condition' }).first().click();
  await page.locator('.ssg-advanced-filter-row').nth(0).locator('select.ssg-advanced-filter-column').selectOption('stage');
  await page.locator('.ssg-advanced-filter-row').nth(0).getByRole('button', { name: 'Negotiation' }).click();
  await page.getByRole('button', { name: '+ Condition' }).first().click();
  await page.locator('.ssg-advanced-filter-row').nth(1).locator('select.ssg-advanced-filter-column').selectOption('amount');
  await page.locator('.ssg-advanced-filter-row').nth(1).locator('input').click();
  await page.keyboard.type('300,000', { delay: 30 });
  await page.waitForTimeout(400);
  log('A1 before apply: rows shown', (await H('shown')).length, 'events', (await H('ev')) - ev0, await H('ui'));
  await page.screenshot({ path: '../shots/10-A-draft.png' });
  await page.getByRole('button', { name: 'Apply' }).click();
  await page.waitForTimeout(500);
  await check('A2 after apply', EXPECT_A);
  log('A2 events', await H('evs', ev0));
  log('A2 state', await page.evaluate(() => window.__af2.grid().getState().filters));
  log('A2 ui', await H('ui'));
  await page.screenshot({ path: '../shots/11-A-applied.png' });

  // --- C: AND with column filter (header field), global search
  ev0 = await H('ev');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  log('C0 after Esc ui', await H('ui'), 'panel open?', await page.locator('.ssg-toolpanel').count());
  const companyField = page.locator('[data-ssg-header-filter-key="company"] input');
  await companyField.click();
  await page.keyboard.type('acme', { delay: 40 });
  await page.waitForTimeout(800);
  await check('C1 + header company contains acme', `(${EXPECT_A}) && r.company.toLowerCase().includes('acme')`);
  const search = page.getByPlaceholder('Filter all columns');
  await search.click();
  await page.keyboard.type('Pilot', { delay: 40 });
  await page.waitForTimeout(900);
  await check('C2 + global search Pilot', `(${EXPECT_A}) && r.company.toLowerCase().includes('acme') && r.deal.includes('Pilot')`);
  log('C events', (await H('evs', ev0)).map((e) => e.type + ':' + JSON.stringify(e.payload).slice(0, 160)));
  log('C ui', await H('ui'));
  await page.screenshot({ path: '../shots/12-C-combined.png' });
  // clear search + header field
  await search.fill('');
  await companyField.fill('');
  await page.waitForTimeout(900);
  await check('C3 back to A', EXPECT_A);

  // --- D: draft persists after close; revert; chip x drops draft
  await page.getByRole('button', { name: 'Advanced filter', exact: true }).click();
  await page.waitForTimeout(400);
  ev0 = await H('ev');
  await page.locator('.ssg-advanced-filter-row').nth(1).getByRole('button', { name: 'Remove this condition' }).click();
  await page.waitForTimeout(300);
  log('D1 draft after remove', await H('ui'), 'shown', (await H('shown')).length);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.waitForTimeout(300);
  await check('D2 closed (table still A)', EXPECT_A);
  await page.getByRole('button', { name: 'Advanced filter', exact: true }).click();
  await page.waitForTimeout(400);
  log('D3 reopened ui', await H('ui'), 'rows in builder', await page.locator('.ssg-advanced-filter-row').count());
  await page.getByRole('button', { name: 'Revert', exact: true }).click();
  await page.waitForTimeout(300);
  log('D4 after revert', await H('ui'), 'rows in builder', await page.locator('.ssg-advanced-filter-row').count());
  log('D events (expect 0)', (await H('ev')) - ev0);
  // modify again then remove via chip x
  await page.locator('.ssg-advanced-filter-row').nth(1).getByRole('button', { name: 'Remove this condition' }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.waitForTimeout(300);
  const chipX = page.getByRole('button', { name: 'Clear the advanced filter' });
  log('D5 chip x count', await chipX.count());
  ev0 = await H('ev');
  await chipX.first().click();
  await page.waitForTimeout(500);
  await check('D6 after chip x (all rows)', 'true');
  log('D6 events', (await H('evs', ev0)).map((e) => e.type + ':' + JSON.stringify(e.payload)));
  await page.getByRole('button', { name: 'Advanced filter', exact: true }).click();
  await page.waitForTimeout(400);
  log('D7 builder after chip x', await H('ui'), 'rows in builder', await page.locator('.ssg-advanced-filter-row').count());
  await page.screenshot({ path: '../shots/13-D-after-chipx.png' });

  console.log('--- console');
  console.log(logs.filter((l) => !l.includes('React DevTools') && !l.includes('[HMR]')).join('\n'));
  require('fs').writeFileSync('../af-flow.out.txt', out.join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
