const { open, waitRows } = require('./lib');
const { install } = require('./helpers');
const log = (...a) => console.log(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
(async () => {
  const { browser, page, logs } = await open('/');
  await waitRows(page);
  await install(page);
  const H = (fn, ...args) => page.evaluate(([fn, args]) => window.__h[fn](...args), [fn, args]);
  const st = () => page.evaluate(() => window.__af2.grid().getState());
  const apply = (patch) => page.evaluate((p) => window.__af2.grid().applyState(p), patch);
  // hidden column
  await apply({ filters: { advancedFilter: { join: 'and', items: [ { columnKey: 'region', filter: { kind: 'set', values: ['EMEA'] } } ] } } });
  await page.waitForTimeout(200);
  const s0 = await st();
  log('G0 shown', (await H('shown')).length, 'columns state', s0.columns.map((c) => c.key + (c.visible === false ? '(hidden)' : '')).join(','));
  await apply({ columns: s0.columns.map((c) => (c.key === 'region' ? { ...c, visible: false } : c)) });
  await page.waitForTimeout(400);
  log('G1 after hiding region: shown', (await H('shown')).length, 'expected', (await H('expect', "r.region === 'EMEA'")).length, 'state af', JSON.stringify((await st()).filters.advancedFilter));
  await page.getByRole('button', { name: 'Advanced filter', exact: true }).click();
  await page.waitForTimeout(400);
  log('G2 row column options', await page.locator('.ssg-advanced-filter-row').first().locator('select.ssg-advanced-filter-column option').allTextContents(), 'selected', await page.locator('.ssg-advanced-filter-row').first().locator('select.ssg-advanced-filter-column').inputValue());
  await page.getByRole('button', { name: '+ Condition', exact: true }).last().click();
  log('G3 new row options', await page.locator('.ssg-advanced-filter-row').last().locator('select.ssg-advanced-filter-column option').allTextContents());
  log('G3 chip', await page.evaluate(() => [...document.querySelectorAll('.ssg-filter-chip')].map((e) => e.textContent)));
  await page.screenshot({ path: '../shots/40-G-hidden.png' });
  // switch the hidden-column row to another column -> region disappears from its options?
  await page.locator('.ssg-advanced-filter-row').first().locator('select.ssg-advanced-filter-column').selectOption('stage');
  log('G4 after switching away, first row options include Region?', (await page.locator('.ssg-advanced-filter-row').first().locator('select.ssg-advanced-filter-column option').allTextContents()).includes('Region'));
  await page.getByRole('button', { name: 'Revert', exact: true }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  // remove the column from columns (simulate deploy without region) via onColumnsChange? use applyState columns without region
  // IME in value input
  await apply({ filters: { advancedFilter: null } });
  await page.getByRole('button', { name: 'Advanced filter', exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: '+ Condition', exact: true }).last().click();
  const r0 = page.locator('.ssg-advanced-filter-row').first();
  await r0.locator('select.ssg-advanced-filter-column').selectOption('notes');
  await r0.locator('input').click();
  const cdp = await page.context().newCDPSession(page);
  const n0 = await H('ev');
  await cdp.send('Input.imeSetComposition', { text: 'ようふぉ', selectionStart: 4, selectionEnd: 4 });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  log('IME1 Enter during composition: events', (await H('ev')) - n0, 'input', await r0.locator('input').inputValue(), 'draft', (await H('ui')).draft);
  await cdp.send('Input.insertText', { text: '要フォロー' });
  await page.waitForTimeout(200);
  log('IME2 committed: input', await r0.locator('input').inputValue(), 'events', (await H('ev')) - n0, 'shown', (await H('shown')).length);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  log('IME3 Enter after commit: events', (await H('ev')) - n0, 'shown', (await H('shown')).length, 'expected', (await H('expect', "r.notes.includes('要フォロー')")).length, 'active', (await H('ui')).active);
  // Escape inside input: closes panel? draft kept?
  await r0.locator('input').click();
  await page.keyboard.type('x');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  log('ESC1 panel open', await page.locator('.ssg-toolpanel').count(), 'active', (await H('ui')).active);
  await page.getByRole('button', { name: 'Advanced filter', exact: true }).click();
  await page.waitForTimeout(300);
  log('ESC2 reopened: value', await page.locator('.ssg-advanced-filter-row').first().locator('input').inputValue(), 'draft', (await H('ui')).draft);
  console.log('--- console');
  console.log(logs.filter((l) => !l.includes('React DevTools') && !l.includes('[HMR]')).join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
