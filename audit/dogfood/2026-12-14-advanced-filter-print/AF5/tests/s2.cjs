// 否定・空白・まとまり・日付の範囲・すべてクリアの違い・保存と復元
const L = require('./lib.cjs');
const MODE = process.argv[2] ?? 'signal';
const out = [];
const rec = (k, v) => { out.push([k, v]); console.log(k, typeof v === 'string' ? v : JSON.stringify(v)); };
(async () => {
  const { browser, page, logs } = await L.open(`http://127.0.0.1:5815/?rows=${MODE}&fail=0`);
  await page.waitForSelector('.ssg-root', { timeout: 20000 });
  await L.sleep(500);
  const all = await L.rows(page);
  const keysOf = (pred) => all.filter(pred).map((r) => r.id);
  const check = async (label, pred) => { const v = await L.viewKeys(page); const e = keysOf(pred); rec(label, { n: v.length, expected: e.length, same: L.sameSet(v, e) }); };
  await page.click('[data-test=open-af]');
  await L.sleep(600);
  const top = page.locator('.ssg-advanced-filter > .ssg-advanced-filter-add');
  await top.locator('text=+ 条件').click();
  await top.locator('text=+ まとまり').click();
  await top.locator('text=+ 条件').click();
  const rows = page.locator('[data-ssg-advanced-filter-row]');
  rec('rows.count', await rows.count());
  // 行の並び: 0 = 上の条件, 1 = まとまりの中, 2 = 上の条件
  await rows.nth(0).locator('.ssg-advanced-filter-column').selectOption('result');
  await rows.nth(0).locator('.ssg-advanced-filter-operator').selectOption('noneOf');
  await rows.nth(0).locator('.ssg-advanced-filter-choice', { hasText: '良好' }).click();
  await rows.nth(0).locator('.ssg-advanced-filter-choice', { hasText: '未実施' }).click();
  await rows.nth(1).locator('.ssg-advanced-filter-column').selectOption('note');
  await rows.nth(1).locator('.ssg-advanced-filter-operator').selectOption('notBlank');
  await page.locator('.ssg-advanced-filter-add--group button').click();
  await rows.nth(2).locator('.ssg-advanced-filter-column').selectOption('measured');
  await rows.nth(2).locator('.ssg-advanced-filter-operator').selectOption('lessThan');
  await rows.nth(2).locator('.ssg-advanced-filter-input').click();
  await page.keyboard.type('10');
  await rows.nth(3).locator('.ssg-advanced-filter-column').selectOption('equipName');
  await rows.nth(3).locator('.ssg-advanced-filter-operator').selectOption('notContains');
  await rows.nth(3).locator('.ssg-advanced-filter-input').click();
  await page.keyboard.type('ポンプ');
  await L.sleep(300);
  rec('draft.view', (await L.viewKeys(page)).length);
  rec('draft.incomplete', await page.locator('.ssg-advanced-filter-row--incomplete').count());
  await page.screenshot({ path: `../shots/s2-${MODE}-draft.png` });
  await page.click('.ssg-advanced-filter-apply');
  await L.sleep(400);
  const pred1 = (r) => !['良好', '未実施'].includes(r.result) && (r.note !== '' || (r.measured !== null && r.measured < 10)) && !r.equipName.includes('ポンプ');
  await check('A.applied', pred1);
  rec('A.state', (await L.af(page)).advancedFilter);
  rec('A.counts', await L.logCounts(page));
  rec('A.chip', await page.evaluate(() => document.querySelector('.ssg-filter-chip--advanced')?.innerText.replace(/\s+/g, ' ')));
  // 日付の範囲を足す
  await top.locator('text=+ 条件').click();
  await rows.nth(4).locator('.ssg-advanced-filter-column').selectOption('inspectedAt');
  await rows.nth(4).locator('.ssg-advanced-filter-operator').selectOption('between');
  await L.sleep(200);
  rec('B.dateRow', (await rows.nth(4).evaluate((e) => e.outerHTML)).replace(/<option[^>]*>[^<]*<\/option>/g, '').slice(0, 1500));
  const dateInputs = rows.nth(4).locator('input');
  await dateInputs.nth(0).fill('2026-03-01');
  await dateInputs.nth(1).fill('2026-06-30');
  await page.click('.ssg-advanced-filter-apply');
  await L.sleep(400);
  const pred2 = (r) => pred1(r) && r.inspectedAt >= '2026-03-01' && r.inspectedAt <= '2026-06-30';
  await check('B.applied', pred2);
  rec('B.dateItem', (await L.af(page)).advancedFilter.items.at(-1));
  rec('B.chip', await page.evaluate(() => document.querySelector('.ssg-filter-chip--advanced')?.innerText.replace(/\s+/g, ' ')));
  await page.screenshot({ path: `../shots/s2-${MODE}-applied.png` });
  // 保存
  const saved = await page.evaluate(() => window.__grid.getState());
  await page.click('[data-test=save]');
  // 列フィルターを足す(列フィルター かつ 詳細)
  await page.evaluate((s) => window.__grid.applyState({ filters: { columnFilters: { location: { kind: 'set', values: ['倉庫A', '倉庫B'] } }, advancedFilter: s.filters.advancedFilter } }), saved);
  await L.sleep(400);
  await check('C.col+af', (r) => pred2(r) && ['倉庫A', '倉庫B'].includes(r.location));
  rec('C.topbar', await page.evaluate(() => document.querySelector('.ssg-root').innerText.split('\n').slice(0, 9).join(' / ')));
  // パネルの「すべてクリア」= 列フィルターだけ
  await page.click('[data-test=open-af]');
  await L.sleep(500);
  rec('C.belowNote', await page.evaluate(() => [...document.querySelectorAll('.ssg-advanced-filter p, .ssg-advanced-filter-foot ~ *')].map((e) => e.textContent).join(' | ')));
  const c0 = await L.logCounts(page);
  await page.click('.ssg-filter-manage-clear-all');
  await L.sleep(400);
  await check('D.panelClearAll', pred2);
  rec('D.filters', await L.af(page));
  rec('D.counts', { before: c0, after: await L.logCounts(page) });
  // チップバーの「すべてクリア」= 両方
  await page.evaluate((s) => window.__grid.applyState({ filters: { columnFilters: { location: { kind: 'set', values: ['倉庫A'] } }, advancedFilter: s.filters.advancedFilter } }), saved);
  await L.sleep(300);
  const c1 = await L.logCounts(page);
  await page.click('.ssg-filter-chip-bar-clear-all');
  await L.sleep(400);
  rec('E.chipClearAll.view', (await L.viewKeys(page)).length);
  rec('E.filters', await L.af(page));
  rec('E.counts', { before: c1, after: await L.logCounts(page) });
  // 保存した絞り込みを戻す
  await page.click('[data-test=restore]');
  await L.sleep(400);
  await check('F.restore', pred2);
  rec('F.same', JSON.stringify((await L.af(page)).advancedFilter) === JSON.stringify(saved.filters.advancedFilter));
  // 下書きを作ってから applyState(別の詳細フィルター)→ 下書きを捨てる
  await page.click('[data-test=open-af]');
  await L.sleep(400);
  await top.locator('text=+ 条件').click();
  rec('G.draft', await L.draftState(page));
  await page.click('[data-test=sample]');
  await L.sleep(400);
  rec('G.afterApplyState.state', await L.draftState(page));
  rec('G.afterApplyState.rows', await rows.count());
  await check('G.sample', (r) => r.location === '第1工場' || (r.measured !== null && r.measured >= 80));
  // columnFilters だけ渡す → 外れる
  await page.evaluate(() => window.__grid.applyState({ filters: { columnFilters: { result: { kind: 'set', values: ['不良'] } } } }));
  await L.sleep(300);
  rec('H.onlyColumnFilters', await L.af(page));
  await check('H.view', (r) => r.result === '不良');
  // どちらも渡さない(sort だけ)→ そのまま
  await page.click('[data-test=sample]');
  await L.sleep(200);
  await page.evaluate(() => window.__grid.applyState({ sort: [{ key: 'measured', direction: 'desc' }] }));
  await L.sleep(300);
  rec('I.sortOnly', !!(await L.af(page)).advancedFilter);
  // filters に globalText だけ
  await page.evaluate(() => window.__grid.applyState({ filters: { globalText: 'ボイラー' } }));
  await L.sleep(800);
  rec('J.globalOnly', await L.af(page));
  // null で外す
  await page.evaluate(() => window.__grid.applyState({ filters: { advancedFilter: null } }));
  await L.sleep(300);
  rec('K.null', await L.af(page));
  rec('lastFilters', await page.evaluate(() => window.__log.filters.slice(-4)));
  console.log('LOGS\n' + logs.join('\n'));
  require('fs').writeFileSync(`../s2-${MODE}.json`, JSON.stringify(out, null, 1));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
