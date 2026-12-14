const { open, waitRows } = require('./lib');
const { install } = require('./helpers');
const log = (...a) => console.log(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
(async () => {
  const { browser, page, logs } = await open('/');
  await waitRows(page);
  await install(page);
  const H = (fn, ...args) => page.evaluate(([fn, args]) => window.__h[fn](...args), [fn, args]);
  const check = async (label, predSrc) => {
    const r = await page.evaluate((src) => { const s = window.__h.shown(); const e = window.__h.expect(src); const ss = new Set(s); const es = new Set(e); return { shown: s.length, expected: e.length, same: window.__h.same(s, e), extra: s.filter((x) => !es.has(x)).slice(0, 5), missing: e.filter((x) => !ss.has(x)).slice(0, 5) }; }, predSrc);
    log(label, r);
    return r;
  };
  const row = (i) => page.locator('.ssg-advanced-filter-items .ssg-advanced-filter-row').nth(i);
  await page.getByRole('button', { name: 'Advanced filter', exact: true }).click();
  await page.waitForSelector('.ssg-advanced-filter');
  // top stays "all"
  // 1: close date between
  await page.getByRole('button', { name: '+ Condition', exact: true }).first().click();
  await row(0).locator('select.ssg-advanced-filter-column').selectOption('closeDate');
  await row(0).locator('select.ssg-advanced-filter-operator').selectOption('between');
  const dates = row(0).locator('input');
  log('between inputs', await dates.count(), await dates.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') + ':' + e.type)));
  await dates.nth(0).fill('2026-07-01');
  await dates.nth(1).fill('2026-09-30');
  log('date values', await dates.evaluateAll((els) => els.map((e) => e.value)));
  // 2: group (any)
  await page.getByRole('button', { name: '+ Group', exact: true }).click();
  const group = page.locator('.ssg-advanced-filter-group').first();
  log('group join', await group.locator('select.ssg-advanced-filter-join-select').inputValue());
  const g0 = group.locator('.ssg-advanced-filter-row').nth(0);
  await g0.locator('select.ssg-advanced-filter-column').selectOption('region');
  await g0.locator('select.ssg-advanced-filter-operator').selectOption('noneOf');
  await g0.getByRole('button', { name: 'Japan', exact: true }).click();
  await g0.getByRole('button', { name: 'APAC', exact: true }).click();
  await group.getByRole('button', { name: '+ Condition', exact: true }).click();
  const g1 = group.locator('.ssg-advanced-filter-row').nth(1);
  await g1.locator('select.ssg-advanced-filter-column').selectOption('notes');
  await g1.locator('select.ssg-advanced-filter-operator').selectOption('notContains');
  await g1.locator('input').click();
  await page.keyboard.type('LEGAL', { delay: 30 });
  // 3: probability < 50
  await page.locator('.ssg-advanced-filter > .ssg-advanced-filter-add').getByRole('button', { name: '+ Condition', exact: true }).click().catch(async () => {
    await page.getByRole('button', { name: '+ Condition', exact: true }).last().click();
  });
  const rows = page.locator('.ssg-advanced-filter-row');
  log('row count', await rows.count());
  const last = rows.last();
  await last.locator('select.ssg-advanced-filter-column').selectOption('probability');
  await last.locator('select.ssg-advanced-filter-operator').selectOption('lessThan');
  await last.locator('input').click();
  await page.keyboard.type('50');
  log('incomplete rows', await page.locator('.ssg-advanced-filter-row--incomplete').count(), 'shown before apply', (await H('shown')).length);
  await page.screenshot({ path: '../shots/20-B-draft.png' });
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.waitForTimeout(500);
  const B = `r.closeDate != null && r.closeDate >= '2026-07-01' && r.closeDate <= '2026-09-30' && (!['Japan','APAC'].includes(r.region) || !r.notes.toLowerCase().includes('legal')) && r.probability < 50`;
  await check('B1 applied', B);
  log('B1 state', await page.evaluate(() => window.__af2.grid().getState().filters.advancedFilter));
  log('B1 chip', await page.evaluate(() => [...document.querySelectorAll('.ssg-filter-chip')].map((e) => e.textContent)));
  // boundaries: <= 50
  await last.locator('select.ssg-advanced-filter-operator').selectOption('lessThanOrEqual');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.waitForTimeout(400);
  await check('B2 <= 50', B.replace('r.probability < 50', 'r.probability <= 50'));
  await last.locator('select.ssg-advanced-filter-operator').selectOption('greaterThanOrEqual');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.waitForTimeout(400);
  await check('B3 >= 50', B.replace('r.probability < 50', 'r.probability >= 50'));
  // blank / not blank / not equals
  await last.locator('select.ssg-advanced-filter-column').selectOption('amount');
  log('after column change operator', await last.locator('select.ssg-advanced-filter-operator').inputValue(), 'value', await last.locator('input').inputValue().catch(() => '(none)'));
  await last.locator('select.ssg-advanced-filter-operator').selectOption('blank');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.waitForTimeout(400);
  await check('B4 amount blank', B.replace('r.probability < 50', 'r.amount == null'));
  await last.locator('select.ssg-advanced-filter-operator').selectOption('notEquals');
  await last.locator('input').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('100000');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.waitForTimeout(400);
  await check('B5 amount != 100000', B.replace('r.probability < 50', 'r.amount != null && r.amount !== 100000'));
  // notes blank in group
  await g1.locator('select.ssg-advanced-filter-operator').selectOption('blank');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.waitForTimeout(400);
  const B6 = `r.closeDate != null && r.closeDate >= '2026-07-01' && r.closeDate <= '2026-09-30' && (!['Japan','APAC'].includes(r.region) || r.notes === '') && r.amount != null && r.amount !== 100000`;
  await check('B6 notes blank in group', B6);
  // group join -> all
  await group.locator('select.ssg-advanced-filter-join-select').selectOption('and');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.waitForTimeout(400);
  await check('B7 group all', B6.replace("|| r.notes === ''", "&& r.notes === ''"));
  // date equals / not equals
  log('B7 dump', await page.evaluate(() => [...document.querySelectorAll('.ssg-advanced-filter-row')].map((r) => [...r.querySelectorAll('select,input')].map((e) => e.value).join('|'))));
  await row(0).locator('select.ssg-advanced-filter-operator').selectOption('notEquals');
  log('date notEquals inputs', await row(0).locator('input').evaluateAll((els) => els.map((e) => e.value)));
  await row(0).locator('input').first().fill('2026-08-15');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.waitForTimeout(400);
  await check('B8 date != 2026-08-15', `r.closeDate != null && r.closeDate !== '2026-08-15' && (!['Japan','APAC'].includes(r.region) && r.notes === '') && r.amount != null && r.amount !== 100000`);
  // "is none of" stage + text equals not
  log('B final ui', await H('ui'));
  await page.screenshot({ path: '../shots/21-B-final.png' });
  console.log('--- console');
  console.log(logs.filter((l) => !l.includes('React DevTools') && !l.includes('[HMR]')).join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
