const { open, counts, viewIds, logs, clearLog, active } = require('./lib.cjs');
const sel = (i, s) => `.ssg-advanced-filter-items .ssg-advanced-filter-row >> nth=${i} >> ${s}`;
async function expected(page, fnSrc) {
  return page.evaluate((src) => { const f = eval(src); return window.__af1.rows().filter(f).map((r) => r.id); }, fnSrc);
}
function cmp(name, got, exp) {
  const g = new Set(got), e = new Set(exp);
  const missing = exp.filter((x) => !g.has(x)), extra = got.filter((x) => !e.has(x));
  console.log(`${name}: got ${got.length} exp ${exp.length} missing ${missing.length} extra ${extra.length}`, missing.slice(0, 3), extra.slice(0, 3));
}
async function ui(page) {
  return page.evaluate(() => ({
    status: document.querySelector('.ssg-advanced-filter-state')?.textContent,
    chips: [...document.querySelectorAll('.ssg-filter-chip, [class*=chip-bar] [class*=chip]')].map((c) => c.textContent).filter(Boolean).slice(0, 6),
    topbar: [...document.querySelectorAll('.ssg-topbar [class*=summary], .ssg-top-bar [class*=summary]')].map((e) => e.textContent),
    tabs: [...document.querySelectorAll('[role=tab]')].map((t) => t.textContent),
  }));
}
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await clearLog(page);
  await page.click('[data-testid=open-adv]');
  await page.waitForTimeout(400);
  await page.selectOption('.ssg-advanced-filter-top select', 'or');
  await page.click('.ssg-advanced-filter-add >> nth=0 >> text=+ 条件');
  await page.selectOption(sel(0, 'select.ssg-advanced-filter-column'), 'region');
  await page.click(sel(0, '.ssg-advanced-filter-choice >> text=関東'));
  await page.click('.ssg-advanced-filter-add >> nth=0 >> text=+ 条件');
  await page.selectOption(sel(1, 'select.ssg-advanced-filter-column'), 'amount');
  await page.click(sel(1, 'input.ssg-advanced-filter-input'));
  await page.keyboard.type('300000', { delay: 20 });
  await page.waitForTimeout(400);
  console.log('before apply counts', await counts(page), 'filters logs', (await logs(page, 'filters')).length, 'state logs', (await logs(page, 'state')).length);
  console.log('ui', JSON.stringify(await ui(page)));
  console.log('getState adv before apply', JSON.stringify((await page.evaluate(() => window.__af1.grid().getState().filters))));
  await page.screenshot({ path: '../shots/t2-draft.png' });
  await page.click('.ssg-advanced-filter-apply');
  await page.waitForTimeout(600);
  console.log('after apply counts', await counts(page), 'active', await active(page));
  const fl = await logs(page, 'filters');
  console.log('filters logs', fl.length, JSON.stringify(fl.map((l) => l.payload)));
  console.log('state logs', (await logs(page, 'state')).length);
  console.log('ui', JSON.stringify(await ui(page)));
  const expA = await expected(page, `(r) => r.region === '関東' || r.amount >= 300000`);
  cmp('A 関東 or amount>=300000', await viewIds(page), expA);
  await page.screenshot({ path: '../shots/t2-applied.png' });
  // close panel with Escape
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  console.log('after esc active', await active(page));
  // global search
  await clearLog(page);
  await page.click('.ssg-root input[placeholder*=グローバル]');
  await page.keyboard.type('ThinkBook', { delay: 15 });
  await page.waitForTimeout(800);
  cmp('B + global ThinkBook', await viewIds(page), await expected(page, `(r) => (r.region === '関東' || r.amount >= 300000) && r.product.includes('ThinkBook')`));
  // header filter qty >=20
  const qtyHeader = page.locator('[data-ssg-header-filter-key=qty] input');
  await qtyHeader.click();
  await page.keyboard.type('>=20', { delay: 15 });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  cmp('C + header qty>=20', await viewIds(page), await expected(page, `(r) => (r.region === '関東' || r.amount >= 300000) && r.product.includes('ThinkBook') && r.qty >= 20`));
  console.log('filters after header', JSON.stringify(await page.evaluate(() => window.__af1.grid().getState().filters)));
  console.log('ui', JSON.stringify(await ui(page)));
  await page.screenshot({ path: '../shots/t2-combined.png' });
  console.log('filters logs', (await logs(page, 'filters')).length);
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
