// 編集への追従・コードで変えたときの下書き・<Show>・キーボードだけ・IME
const L = require('./lib.cjs');
const MODE = process.argv[2] ?? 'signal';
const out = [];
let LOGS = null; const rec = (k, v) => { out.push([k, v]); LOGS?.push("--- " + k); console.log(k, typeof v === 'string' ? v : JSON.stringify(v)); };
(async () => {
  const { browser, page, logs } = await L.open(`http://127.0.0.1:5815/?rows=${MODE}&fail=0`); LOGS = logs;
  await page.waitForSelector('.ssg-root', { timeout: 20000 });
  await L.sleep(500);
  // ── 編集への追従: 詳細フィルター
  const editFirstNote = async (text) => {
    const col = await page.evaluate(() => window.__grid.getColIndex('note'));
    await page.evaluate((c) => { window.__grid.selectCell(0, c); window.__grid.focus(); }, col);
    await L.sleep(150);
    await page.keyboard.press('F2');
    await page.keyboard.press('Control+A');
    await page.keyboard.type(text);
    await page.keyboard.press('Enter');
    await L.sleep(800);
  };
  await page.evaluate(() => window.__grid.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'note', filter: { kind: 'text', value: '異音' } }] } } }));
  await L.sleep(300);
  const k0 = await L.viewKeys(page);
  await editFirstNote('問題なし');
  const k1 = await L.viewKeys(page);
  rec('edit.af', { before: k0.length, after: k1.length, firstStillThere: k1.includes(k0[0]), saves: await page.evaluate(() => window.__log.saves) });
  // 同じことを列フィルターで
  await page.evaluate(() => window.__grid.applyState({ filters: { columnFilters: { note: { kind: 'text', value: '異音' } } } }));
  await L.sleep(300);
  const c0 = await L.viewKeys(page);
  await editFirstNote('問題なし');
  const c1 = await L.viewKeys(page);
  rec('edit.col', { before: c0.length, after: c1.length, firstStillThere: c1.includes(c0[0]) });
  // ── 開いている間にコードで変える → 下書きを捨てる
  await page.evaluate(() => window.__grid.applyState({ filters: { advancedFilter: null, columnFilters: {} } }));
  await page.evaluate(() => window.__grid.openAdvancedFilter());
  await L.sleep(500);
  await page.click('.ssg-advanced-filter > .ssg-advanced-filter-add >> text=+ 条件');
  const rows = page.locator('[data-ssg-advanced-filter-row]');
  await rows.nth(0).locator('.ssg-advanced-filter-column').selectOption('equipName');
  await rows.nth(0).locator('.ssg-advanced-filter-input').click();
  await page.keyboard.type('冷却塔');
  rec('draft.before', await L.draftState(page));
  await page.evaluate(() => window.__grid.applyState({ filters: { advancedFilter: { join: 'or', items: [{ columnKey: 'location', filter: { kind: 'set', values: ['研究棟'] } }] } } }));
  await L.sleep(400);
  rec('draft.afterCode.state', await L.draftState(page));
  rec('draft.afterCode.rows', await rows.count());
  rec('draft.afterCode.firstCol', await rows.nth(0).locator('.ssg-advanced-filter-column').inputValue());
  rec('draft.afterCode.active', await L.active(page));
  // 列フィルターだけをコードで変えたとき(詳細は変えない)→ 下書きは残るか
  await rows.nth(0).locator('.ssg-advanced-filter-choice', { hasText: '倉庫A' }).click();
  rec('draft2.before', await L.draftState(page));
  await page.evaluate(() => window.__grid.applyState({ filters: { columnFilters: { result: { kind: 'set', values: ['不良'] } }, advancedFilter: window.__grid.getState().filters.advancedFilter } }));
  await L.sleep(300);
  rec('draft2.afterColumnOnly', await L.draftState(page));
  // ── 隠した列の条件
  await page.evaluate(() => window.__grid.applyState({ filters: { columnFilters: {}, advancedFilter: { join: 'and', items: [{ columnKey: 'note', filter: { kind: 'text', value: '錆' } }] } } }));
  await page.evaluate(() => window.__grid.applyState({ columns: [{ key: 'note', hidden: true }] }));
  await L.sleep(300);
  rec('hidden.state', await page.evaluate(() => window.__grid.getState().columns));
  rec('hidden.view', (await L.viewKeys(page)).length);
  await page.evaluate(() => window.__grid.openAdvancedFilter());
  await L.sleep(400);
  rec('hidden.row0.cols', await rows.nth(0).locator('.ssg-advanced-filter-column option').allTextContents());
  await page.click('.ssg-advanced-filter > .ssg-advanced-filter-add >> text=+ 条件');
  rec('hidden.newrow.cols', await rows.nth(1).locator('.ssg-advanced-filter-column option').allTextContents());
  await page.screenshot({ path: `../shots/s3-${MODE}-hidden.png` });
  await page.evaluate(() => window.__grid.applyState({ columns: [{ key: 'note', hidden: false }] }));
  // ── <Show> で出し入れ
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__grid.applyState({ filters: { advancedFilter: { join: 'or', items: [{ columnKey: 'location', filter: { kind: 'set', values: ['研究棟'] } }, { columnKey: 'result', filter: { kind: 'set', values: ['不良'] } }] } } }));
  await page.evaluate(() => window.__grid.openAdvancedFilter());
  await L.sleep(400);
  await page.click('.ssg-advanced-filter > .ssg-advanced-filter-add >> text=+ 条件');
  await rows.nth(2).locator('.ssg-advanced-filter-column').selectOption('equipName');
  await rows.nth(2).locator('.ssg-advanced-filter-input').fill('クレーン');
  rec('show.beforeHide.draft', await L.draftState(page));
  const fc = await L.logCounts(page);
  await page.click('[data-test=toggle]');
  await L.sleep(400);
  rec('show.hidden', { root: await page.locator('.ssg-root').count(), popups: await page.locator('.ssg-toolpanel').count() });
  const staleResult = await page.evaluate(async () => { const g = window.__grid; g.openAdvancedFilter(); const p = await g.print(); return { state: g.getState().filters, print: p }; });
  rec('show.staleHandle', staleResult);
  await page.click('[data-test=toggle]');
  await L.sleep(800);
  rec('show.remount.filters', await L.af(page));
  rec('show.remount.view', (await L.viewKeys(page)).length);
  rec('show.counts', { before: fc, after: await L.logCounts(page) });
  console.log('LOGS\n' + logs.join('\n'));
  require('fs').writeFileSync(`../s3-${MODE}.json`, JSON.stringify(out, null, 1));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
