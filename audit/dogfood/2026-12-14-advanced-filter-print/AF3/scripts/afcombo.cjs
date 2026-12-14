// 詳細フィルターとほかの絞り込み(見出しの欄・全体の検索)・下書き・チップ・すべてクリア・applyState
const { open } = require('./lib.cjs');
const L = require('./aflib.cjs');
const log = (...a) => console.log(...a);
const SPEC = { join: 'or', items: [{ col: 'dept', op: 'anyOf', values: ['営業部'] }, { col: 'amount', op: '>=', value: 300000 }] };

(async () => {
  const { browser, page, logs } = await open('fail=0&headerFilters');
  // 見出しの欄で 摘要 に「出張」(1 文字ずつ)
  const hf = page.locator('[data-ssg-header-filter-key="memo"] input').first();
  await hf.click();
  await page.keyboard.type('出張', { delay: 30 });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
  // 全体の検索
  const gf = page.locator('.ssg-bar-input').first();
  await gf.click();
  await page.keyboard.type('山田商事', { delay: 30 });
  await page.waitForTimeout(1200);
  const pre = [{ col: 'memo', op: 'contains', value: '出張' }];
  const ePre = await L.expected(page, null, { pre, global: '山田商事' });
  log('pre expected', JSON.stringify(ePre), 'shown', await page.evaluate(() => window.__af3.grid.getRowCounts().shown), 'calls', await page.evaluate(() => window.__af3.filterCalls.length));

  await L.openBuilder(page);
  await page.locator(`${L.AF} .ssg-advanced-filter-top select`).selectOption('or');
  await page.getByRole('button', { name: '+ 条件' }).first().click();
  await page.getByRole('button', { name: '+ 条件' }).first().click();
  await L.setRow(page, 0, { col: 'dept', choices: ['営業部'] });
  await L.setRow(page, 1, { col: 'amount', op: 'greaterThanOrEqual', value: '300000' });
  log('info line', await page.locator(`${L.AF} .ssg-advanced-filter-info`).allTextContents());
  const e1 = await L.expected(page, SPEC, { pre, global: '山田商事' });
  log('expected', JSON.stringify(e1));
  log('apply', JSON.stringify(await L.applyAndMeasure(page)));
  log('after', JSON.stringify(await L.snapshot(page)));
  log('compare', JSON.stringify(await L.compareShown(page)));
  await page.screenshot({ path: '/tmp/dogfood-afp/AF3/shots/combo-applied.png' });

  // 下書きを作ってパネルを閉じる → 開き直す
  await page.getByRole('button', { name: '+ 条件' }).first().click();
  await L.setRow(page, 2, { col: 'tax', choices: ['非課税'] });
  const before = await L.snapshot(page);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  log('after Esc: panel?', await page.locator('.ssg-toolpanel').count(), 'active', (await L.snapshot(page)).active);
  await L.openBuilder(page);
  await page.waitForTimeout(300);
  const reopened = await L.snapshot(page);
  log('draft kept', before.draftState, '->', reopened.draftState, 'rows', await page.locator(`${L.AF} [data-ssg-advanced-filter-row]`).count(), 'shown', reopened.shown, 'calls', reopened.filterCalls);
  // 元に戻す
  await page.getByRole('button', { name: '元に戻す' }).click();
  await page.waitForTimeout(200);
  log('after revert', JSON.stringify(await L.snapshot(page)), 'rows', await page.locator(`${L.AF} [data-ssg-advanced-filter-row]`).count());

  // 下書きを作ってからチップの × で外す → 下書きは捨てる
  await page.getByRole('button', { name: '+ 条件' }).first().click();
  await page.keyboard.press('Escape');
  const chipX = page.locator('.ssg-filter-chip--advanced .ssg-filter-chip-clear');
  log('chip x label', await chipX.getAttribute('aria-label'));
  await chipX.click();
  await page.waitForTimeout(800);
  log('after chip x', JSON.stringify(await L.snapshot(page)));
  const ePre2 = await L.expected(page, null, { pre, global: '山田商事' });
  log('expected (pre only)', ePre2.count);
  await L.openBuilder(page);
  log('builder after chip x rows', await page.locator(`${L.AF} [data-ssg-advanced-filter-row]`).count(), (await L.snapshot(page)).draftState);

  // applyState で入れる
  const AFSTATE = { join: 'or', items: [{ columnKey: 'dept', filter: { kind: 'set', values: ['営業部'] } }, { columnKey: 'amount', filter: { kind: 'numberSet', condition: { mode: 'comparison', operator: '>=', value: 300000 }, set: null } }] };
  await page.evaluate((af) => window.__af3.grid.applyState({ filters: { advancedFilter: af } }), AFSTATE);
  await page.waitForTimeout(800);
  log('after applyState(af)', JSON.stringify(await L.snapshot(page)));
  log('compare', JSON.stringify(await (async () => { await L.expected(page, SPEC, { pre, global: '山田商事' }); return L.compareShown(page); })()));
  log('builder rows', await page.locator(`${L.AF} [data-ssg-advanced-filter-row]`).count(), await page.locator(`${L.AF} .ssg-advanced-filter-fixed`).count());

  // パネルの「すべてクリア」= 列フィルターだけ
  await page.locator('.ssg-filter-manage-clear-all').click();
  await page.waitForTimeout(800);
  const sAfterPanelClear = await L.snapshot(page);
  log('after panel clear-all', JSON.stringify(sAfterPanelClear));
  log('state', await page.evaluate(() => JSON.stringify(window.__af3.grid.getState().filters)));
  log('header filter input value', await hf.inputValue());

  // チップバーの「すべてクリア」= 詳細も
  await page.keyboard.press('Escape');
  await page.locator('.ssg-filter-chip-bar-clear-all').click();
  await page.waitForTimeout(800);
  log('after chipbar clear-all', JSON.stringify(await L.snapshot(page)));
  log('state', await page.evaluate(() => JSON.stringify(window.__af3.grid.getState().filters)), 'global input', await gf.inputValue());

  // applyState の 3 通り
  await page.evaluate((af) => window.__af3.grid.applyState({ filters: { advancedFilter: af } }), AFSTATE);
  await page.waitForTimeout(500);
  const c0 = await page.evaluate(() => window.__af3.filterCalls.length);
  await page.evaluate(() => window.__af3.grid.applyState({ filters: { globalText: '東京' } }));
  await page.waitForTimeout(800);
  log('applyState globalText only -> af kept?', await page.evaluate(() => JSON.stringify(window.__af3.grid.getState().filters)), 'calls +', (await page.evaluate(() => window.__af3.filterCalls.length)) - c0);
  await page.evaluate(() => window.__af3.grid.applyState({ filters: { columnFilters: {} } }));
  await page.waitForTimeout(800);
  log('applyState columnFilters only -> af removed?', await page.evaluate(() => JSON.stringify(window.__af3.grid.getState().filters)));
  await page.evaluate((af) => window.__af3.grid.applyState({ filters: { advancedFilter: af } }), AFSTATE);
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__af3.grid.applyState({ sort: [{ key: 'amount', direction: 'desc' }] }));
  await page.waitForTimeout(800);
  log('applyState sort only -> af kept?', await page.evaluate(() => JSON.stringify(window.__af3.grid.getState().filters.advancedFilter ?? null).slice(0, 80)));
  await page.evaluate(() => window.__af3.grid.applyState({ filters: { advancedFilter: null } }));
  await page.waitForTimeout(800);
  log('applyState null', await page.evaluate(() => JSON.stringify(window.__af3.grid.getState().filters)));
  // 無い列の条件
  await page.evaluate(() => window.__af3.grid.applyState({ filters: { advancedFilter: { join: 'or', items: [{ columnKey: 'nope', filter: { kind: 'text', value: 'x' } }, { columnKey: 'memo', filter: { kind: 'text', value: 'トナー' } }] } } }));
  await page.waitForTimeout(800);
  log('applyState unknown column', await page.evaluate(() => JSON.stringify(window.__af3.grid.getState().filters.advancedFilter)));
  // applyState(getState()) の冪等
  const c1 = await page.evaluate(() => window.__af3.filterCalls.length);
  await page.evaluate(() => window.__af3.grid.applyState(window.__af3.grid.getState()));
  await page.waitForTimeout(500);
  log('idempotent calls +', (await page.evaluate(() => window.__af3.filterCalls.length)) - c1);
  log('LOGS\n' + logs.filter((l) => !l.includes('[vite]') && !l.includes('DevTools')).join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
