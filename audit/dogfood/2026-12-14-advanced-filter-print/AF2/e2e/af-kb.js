const { open, waitRows } = require('./lib');
const { install } = require('./helpers');
const log = (...a) => console.log(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
(async () => {
  const { browser, page, logs } = await open('/');
  await waitRows(page);
  await install(page);
  const H = (fn, ...args) => page.evaluate(([fn, args]) => window.__h[fn](...args), [fn, args]);
  const act = async () => (await H('ui')).active;
  const press = async (k, n = 1) => { for (let i = 0; i < n; i++) await page.keyboard.press(k); await page.waitForTimeout(120); return act(); };
  // Start in the grid: click a cell then use Alt+ArrowDown for column menu
  await page.locator('[data-row-key="D-00003"] [data-ssg-col-key="amount"]').click();
  log('K0', await act());
  await press('Alt+ArrowDown');
  log('K1 column menu items', await page.locator('[role="menu"] [role^="menuitem"]').allTextContents());
  await press('Escape');
  log('K2 back', await act());
  // Tab from grid out to... go to the app's Advanced filter button with Shift+Tab
  let a;
  for (let i = 0; i < 25; i++) { a = await press('Shift+Tab'); if (a.startsWith('Advanced filter <BUTTON')) break; }
  log('K3', a);
  log('K4 Enter ->', await press('Enter'));
  await page.waitForTimeout(300);
  log('K5 Enter on +Condition ->', await press('Enter'));
  const tabs = [];
  for (let i = 0; i < 6; i++) tabs.push(await press('Shift+Tab'));
  log('K6 Shift+Tab sequence', tabs);
  // go forward to column select
  let cur = await act();
  for (let i = 0; i < 10 && !cur.startsWith('Column <SELECT'); i++) cur = await press('Tab');
  log('K7', cur);
  await press('ArrowDown', 4); // ID -> Deal -> Company -> Owner -> Stage
  log('K8 column value', await page.locator('.ssg-advanced-filter-row').first().locator('select.ssg-advanced-filter-column').inputValue(), 'active', await act());
  log('K9 Tab ->', await press('Tab'));
  log('K10 Tab ->', await press('Tab'));
  log('K11 Tab ->', await press('Tab'));
  // walk to "Negotiation" chip
  cur = await act();
  for (let i = 0; i < 10 && !cur.startsWith('Negotiation'); i++) cur = await press('Tab');
  log('K12', cur);
  await press('Space');
  log('K13 pressed?', await page.locator('.ssg-advanced-filter-choice', { hasText: 'Negotiation' }).getAttribute('aria-pressed'), 'active', await act());
  // tab to Apply
  const seq = [];
  cur = await act();
  for (let i = 0; i < 15 && !cur.startsWith('Apply'); i++) { cur = await press('Tab'); seq.push(cur.split(' <')[0]); }
  log('K14 tab path to Apply', seq);
  await press('Enter');
  await page.waitForTimeout(300);
  log('K15 after Apply', await act(), 'shown', (await H('shown')).length, 'expected', (await H('expect', "r.stage === 'Negotiation'")).length);
  // remove condition with keyboard: tab to its x and press Enter; where does focus go?
  cur = await act();
  for (let i = 0; i < 15 && !cur.startsWith('Remove this condition'); i++) cur = await press('Tab');
  log('K16', cur);
  log('K17 after Enter on x ->', await press('Enter'));
  log('K18 next Tab ->', await press('Tab'));
  // Escape closes? return focus?
  log('K19 Esc ->', await press('Escape'), 'panel', await page.locator('.ssg-toolpanel').count());
  // date input keyboard typing via Tab focus
  await page.getByRole('button', { name: 'Advanced filter', exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Revert', exact: true }).click().catch(() => {});
  await page.getByRole('button', { name: '+ Condition', exact: true }).last().click();
  const r = page.locator('.ssg-advanced-filter-row').last();
  await r.locator('select.ssg-advanced-filter-column').selectOption('closeDate');
  await r.locator('select.ssg-advanced-filter-operator').focus();
  await press('Tab');
  log('K20 focus', await act());
  await page.keyboard.type('08152026', { delay: 40 });
  log('K21 date typed value', await r.locator('input').inputValue());
  console.log('--- console');
  console.log(logs.filter((l) => !l.includes('React DevTools') && !l.includes('[HMR]')).join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
