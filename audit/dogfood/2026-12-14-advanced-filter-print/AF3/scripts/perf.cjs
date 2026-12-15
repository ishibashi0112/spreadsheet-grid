// 本番ビルドで: 組み立ての応答・適用の時間・印刷の時間
const { open } = require('./lib.cjs');
const L = require('./aflib.cjs');
const P = require('./printlib.cjs');
const log = (...a) => console.log(...a);

async function timeUi(page, action, check, arg) {
  // action の後、check が真になるまでの時間(ページの中の時計)
  await page.evaluate(() => { window.__lt = []; window.__ltObs?.disconnect(); window.__ltObs = new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }); window.__ltObs.observe({ type: 'longtask' }); window.__t0 = performance.now(); });
  await action();
  await page.waitForFunction(check, arg, { polling: 'raf', timeout: 60000 });
  return page.evaluate(() => ({ ms: Math.round(performance.now() - window.__t0), lt: window.__lt.slice() }));
}

(async () => {
  const { browser, page, logs, loadMs } = await open('fail=0');
  log('load', loadMs);
  await P.installPrintSpy(page);
  await L.openBuilder(page);
  const addBtn = page.getByRole('button', { name: '+ 条件' }).first();
  const rows = () => page.locator(`${L.AF} [data-ssg-advanced-filter-row]`).count();
  for (let i = 1; i <= 4; i += 1) {
    const r = await timeUi(page, () => addBtn.click(), (n) => document.querySelectorAll('[data-ssg-advanced-filter-row]').length >= n, i);
    log('add cond', i, JSON.stringify(r));
  }
  // 列を 担当(set・300 人) に替える: 候補の集め方
  let r = await timeUi(page, () => L.rowAt(page, 0).locator('select.ssg-advanced-filter-column').selectOption('staff'), () => document.querySelectorAll('[data-ssg-advanced-filter-row]')[0].querySelectorAll('.ssg-advanced-filter-choice').length > 0);
  log('switch to staff', JSON.stringify(r), 'choices', await L.rowAt(page, 0).locator('.ssg-advanced-filter-choice').count(), await L.rowAt(page, 0).locator('.ssg-advanced-filter-note').textContent());
  r = await timeUi(page, () => L.rowAt(page, 1).locator('select.ssg-advanced-filter-column').selectOption('dept'), () => document.querySelectorAll('[data-ssg-advanced-filter-row]')[1].querySelectorAll('.ssg-advanced-filter-choice').length > 0);
  log('switch to dept', JSON.stringify(r));
  // 値の打鍵の応答
  await L.rowAt(page, 2).locator('select.ssg-advanced-filter-column').selectOption('memo');
  await L.rowAt(page, 2).locator('input').click();
  const typeTimes = [];
  for (const ch of ['出', '張', '費']) {
    const rr = await timeUi(page, () => page.keyboard.insertText(ch), (c) => document.querySelectorAll('[data-ssg-advanced-filter-row]')[2].querySelector('input').value.endsWith(c), ch);
    typeTimes.push(rr.ms);
  }
  log('typing ms', typeTimes);
  // 下書きの間は表は 100 万行のまま
  log('draft shown', await page.evaluate(() => window.__af3.grid.getRowCounts().shown));
  // 4 つとも消して、計測用の条件を applyState では無く画面で
  await page.getByRole('button', { name: 'すべて消す' }).click();

  const scenarios = [
    { name: 'OR', build: async () => {
      await page.locator(`${L.AF} .ssg-advanced-filter-top select`).selectOption('or');
      await addBtn.click(); await addBtn.click();
      await L.setRow(page, 0, { col: 'dept', choices: ['営業部'] });
      await L.setRow(page, 1, { col: 'amount', op: 'greaterThanOrEqual', value: '300000' });
    }, spec: { join: 'or', items: [{ col: 'dept', op: 'anyOf', values: ['営業部'] }, { col: 'amount', op: '>=', value: 300000 }] } },
    { name: 'OR+group+not', build: async () => {
      await page.getByRole('button', { name: '+ まとまり' }).click();
      await L.setRow(page, 2, { col: 'memo', op: 'notContains', value: '出張' });
      await page.locator(`${L.AF} .ssg-advanced-filter-group .ssg-advanced-filter-add-button`).click();
      await L.setRow(page, 3, { col: 'approved', choices: ['true'] });
    }, spec: { join: 'or', items: [{ col: 'dept', op: 'anyOf', values: ['営業部'] }, { col: 'amount', op: '>=', value: 300000 }, { join: 'and', items: [{ col: 'memo', op: 'notContains', value: '出張' }, { col: 'approved', op: 'anyOf', values: ['true'] }] }] } },
    { name: 'noneOf+dateRange', build: async () => {
      await page.getByRole('button', { name: 'すべて消す' }).click();
      await addBtn.click(); await addBtn.click();
      await L.setRow(page, 0, { col: 'staff', op: 'noneOf' });
      await L.setRow(page, 0, { choices: ['伊藤 さくら', '伊藤 愛'] });
      await L.setRow(page, 1, { col: 'date', op: 'between' });
      await L.rowAt(page, 1).locator('input').nth(0).fill('2026-03-01');
      await L.rowAt(page, 1).locator('input').nth(1).fill('2026-03-31');
    }, spec: { join: 'and', items: [{ col: 'staff', op: 'noneOf', values: ['伊藤 さくら', '伊藤 愛'] }, { col: 'date', op: 'dateBetween', from: '2026-03-01', to: '2026-03-31' }] } },
  ];
  for (const s of scenarios) {
    await s.build();
    await L.expected(page, s.spec);
    const res = await L.applyAndMeasure(page);
    const cmp = await L.compareShown(page);
    log(s.name, JSON.stringify(res), JSON.stringify(cmp));
  }
  // 「すべて消す」→ 適用(100 万行へ戻す)
  await page.getByRole('button', { name: 'すべて消す' }).click();
  log('clear+apply', JSON.stringify(await L.applyAndMeasure(page)), await page.evaluate(() => window.__af3.grid.getRowCounts().shown));
  await page.keyboard.press('Escape');

  // 印刷: 2,709 行 ×2
  await page.evaluate(() => window.__af3.grid.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'date', filter: { kind: 'dateSet', condition: { mode: 'range', from: '2026-03-01', to: '2026-03-02' }, set: null } }, { columnKey: 'amount', filter: { kind: 'number', raw: '1000 以上', parsed: { mode: 'comparison', operator: '>=', value: 1000 } } }] } } }));
  await page.waitForTimeout(800);
  for (let i = 0; i < 2; i += 1) {
    const rr = await page.evaluate(async () => { window.__lt = []; window.__ltObs?.disconnect(); window.__ltObs = new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }); window.__ltObs.observe({ type: 'longtask' }); const s = performance.now(); const x = await window.__af3.grid.print({ title: '取引明細' }); const ms = Math.round(performance.now() - s); await new Promise((r) => setTimeout(r, 300)); return { x, ms, lt: window.__lt.slice() }; });
    log('print 2.7k', JSON.stringify(rr));
  }
  // 12k(確かめ → 印刷する)
  await page.evaluate(() => window.__af3.grid.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'date', filter: { kind: 'dateSet', condition: { mode: 'range', from: '2026-03-01', to: '2026-03-09' }, set: null } }] } } }));
  await page.waitForTimeout(800);
  for (let i = 0; i < 2; i += 1) {
    await page.evaluate(() => { window.__lt = []; window.__ltObs?.disconnect(); window.__ltObs = new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }); window.__ltObs.observe({ type: 'longtask' }); window.__pp = window.__af3.grid.print({ title: '取引明細' }); });
    await page.waitForSelector('.ssg-print-confirm-continue');
    const t0 = Date.now();
    await page.locator('.ssg-print-confirm-continue').click();
    const res = await page.evaluate(async () => { const s = performance.now(); const x = await window.__pp; return { x, ms: Math.round(performance.now() - s) }; });
    await page.waitForTimeout(500);
    log('print 12k', JSON.stringify(res), 'wall', Date.now() - t0, 'lt', JSON.stringify(await page.evaluate(() => window.__lt)));
  }
  log('mem MB', await page.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1e6)));
  log('LOGS\n' + logs.join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
