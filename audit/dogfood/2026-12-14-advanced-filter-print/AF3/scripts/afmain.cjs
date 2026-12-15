const { open } = require('./lib.cjs');
const L = require('./aflib.cjs');
const tag = process.argv[2] || 'dev';
const log = (...a) => console.log(...a);

(async () => {
  const { browser, page, logs, loadMs } = await open('fail=0');
  log('load', loadMs);
  await L.openBuilder(page);

  // ---- S1: いずれか: 部門 = 営業部 または 金額 >= 300,000
  await page.locator(`${L.AF} .ssg-advanced-filter-top select`).selectOption('or');
  await page.getByRole('button', { name: '+ 条件' }).first().click();
  await page.getByRole('button', { name: '+ 条件' }).first().click();
  await L.setRow(page, 0, { col: 'dept', choices: ['営業部'] });
  await L.setRow(page, 1, { col: 'amount', op: 'greaterThanOrEqual', value: '300000' });
  log('S1 draft', JSON.stringify(await L.snapshot(page)));
  const e1 = await L.expected(page, { join: 'or', items: [{ col: 'dept', op: 'anyOf', values: ['営業部'] }, { col: 'amount', op: '>=', value: 300000 }] });
  log('S1 expected', JSON.stringify(e1));
  log('S1 apply', JSON.stringify(await L.applyAndMeasure(page)));
  log('S1 after', JSON.stringify(await L.snapshot(page)));
  log('S1 compare', JSON.stringify(await L.compareShown(page)));
  log('S1 lastCall', JSON.stringify(await page.evaluate(() => window.__af3.filterCalls.at(-1))));
  await page.screenshot({ path: `/tmp/dogfood-afp/AF3/shots/${tag}-s1.png` });

  // ---- S2: 下書きの間は表が変わらない: 3 つ目の条件(まとまり)を足す
  await page.getByRole('button', { name: '+ まとまり' }).click();
  // まとまりの中の最初の条件 = 3 行目
  await L.setRow(page, 2, { col: 'memo', op: 'notContains', value: '出張' });
  await page.locator(`${L.AF} .ssg-advanced-filter-group .ssg-advanced-filter-add-button`).click();
  await L.setRow(page, 3, { col: 'approved', choices: ['true'] });
  log('S2 group join', await page.locator(`${L.AF} .ssg-advanced-filter-group select.ssg-advanced-filter-join-select`).inputValue());
  log('S2 draft', JSON.stringify(await L.snapshot(page)));
  // 外は いずれか、まとまりは「すべて」で始まる(外と逆)
  const e2 = await L.expected(page, {
    join: 'or',
    items: [
      { col: 'dept', op: 'anyOf', values: ['営業部'] },
      { col: 'amount', op: '>=', value: 300000 },
      { join: 'and', items: [{ col: 'memo', op: 'notContains', value: '出張' }, { col: 'approved', op: 'anyOf', values: ['true'] }] },
    ],
  });
  log('S2 expected', JSON.stringify(e2));
  log('S2 apply', JSON.stringify(await L.applyAndMeasure(page)));
  log('S2 after', JSON.stringify(await L.snapshot(page)));
  log('S2 compare', JSON.stringify(await L.compareShown(page)));

  // ---- S3: すべてにして否定と日付の範囲: 外 = すべて
  await page.locator(`${L.AF} .ssg-advanced-filter-top select`).selectOption('and');
  // まとまりを消す
  await page.getByRole('button', { name: 'このまとまりを消す' }).click();
  await L.setRow(page, 0, { col: 'staff', op: 'noneOf' });
  await L.setRow(page, 0, { choices: ['伊藤 さくら', '伊藤 愛'] });
  await L.setRow(page, 1, { col: 'date', op: 'between' });
  const dateInputs = await L.rowAt(page, 1).locator('input').count();
  log('S3 date inputs', dateInputs, await L.rowAt(page, 1).evaluate((el) => el.outerHTML.slice(0, 1500)));
  await L.rowAt(page, 1).locator('input').nth(0).fill('2026-03-01');
  await L.rowAt(page, 1).locator('input').nth(1).fill('2026-03-31');
  log('S3 draft', JSON.stringify(await L.snapshot(page)));
  const e3 = await L.expected(page, { join: 'and', items: [{ col: 'staff', op: 'noneOf', values: ['伊藤 さくら', '伊藤 愛'] }, { col: 'date', op: 'dateBetween', from: '2026-03-01', to: '2026-03-31' }] });
  log('S3 expected', JSON.stringify(e3));
  log('S3 apply', JSON.stringify(await L.applyAndMeasure(page)));
  log('S3 after', JSON.stringify(await L.snapshot(page)));
  log('S3 compare', JSON.stringify(await L.compareShown(page)));
  log('S3 state', await page.evaluate(() => JSON.stringify(window.__af3.grid.getState().filters)));

  // ---- S4: 空白: 摘要が空白 または 金額が空白
  await page.getByRole('button', { name: 'すべて消す' }).click();
  await page.locator(`${L.AF} .ssg-advanced-filter-top select`).selectOption('or');
  await page.getByRole('button', { name: '+ 条件' }).first().click();
  await page.getByRole('button', { name: '+ 条件' }).first().click();
  await L.setRow(page, 0, { col: 'memo', op: 'blank' });
  await L.setRow(page, 1, { col: 'amount', op: 'blank' });
  const e4 = await L.expected(page, { join: 'or', items: [{ col: 'memo', op: 'blank' }, { col: 'amount', op: 'blank' }] });
  log('S4 expected', JSON.stringify(e4));
  log('S4 apply', JSON.stringify(await L.applyAndMeasure(page)));
  log('S4 compare', JSON.stringify(await L.compareShown(page)));

  // ---- S5: 数の境: 金額 未満 1,000 または 金額 等しくない 0 ... 境は 300,000 ちょうど
  await page.getByRole('button', { name: 'すべて消す' }).click();
  await page.getByRole('button', { name: '+ 条件' }).first().click();
  await L.setRow(page, 0, { col: 'amount', op: 'lessThan', value: '１，０００' }); // 全角と区切り
  const e5 = await L.expected(page, { join: 'and', items: [{ col: 'amount', op: '<', value: 1000 }] });
  log('S5 expected', JSON.stringify(e5));
  log('S5 apply', JSON.stringify(await L.applyAndMeasure(page)));
  log('S5 compare', JSON.stringify(await L.compareShown(page)));
  log('S5 state', await page.evaluate(() => JSON.stringify(window.__af3.grid.getState().filters.advancedFilter)));
  await L.setRow(page, 0, { op: 'equals', value: '300000' });
  const e5b = await L.expected(page, { join: 'and', items: [{ col: 'amount', op: 'num=', value: 300000 }] });
  log('S5b expected', JSON.stringify(e5b));
  log('S5b apply', JSON.stringify(await L.applyAndMeasure(page)));
  log('S5b compare', JSON.stringify(await L.compareShown(page)));
  await L.setRow(page, 0, { op: 'notEquals', value: '300000' });
  const e5c = await L.expected(page, { join: 'and', items: [{ col: 'amount', op: 'num!=', value: 300000 }] });
  log('S5c expected', JSON.stringify(e5c));
  log('S5c apply', JSON.stringify(await L.applyAndMeasure(page)));
  log('S5c compare', JSON.stringify(await L.compareShown(page)));
  await L.setRow(page, 0, { op: 'between', value: '1000', to: '2000' });
  const e5d = await L.expected(page, { join: 'and', items: [{ col: 'amount', op: 'between', from: 1000, to: 2000 }] });
  log('S5d expected', JSON.stringify(e5d));
  log('S5d apply', JSON.stringify(await L.applyAndMeasure(page)));
  log('S5d compare', JSON.stringify(await L.compareShown(page)));

  // ---- S6: 文字の否定と等しい
  await page.getByRole('button', { name: 'すべて消す' }).click();
  await page.getByRole('button', { name: '+ 条件' }).first().click();
  await L.setRow(page, 0, { col: 'memo', op: 'notEquals', value: 'トナー' });
  const e6 = await L.expected(page, { join: 'and', items: [{ col: 'memo', op: 'notEquals', value: 'トナー' }] });
  log('S6 expected', JSON.stringify(e6));
  log('S6 apply', JSON.stringify(await L.applyAndMeasure(page)));
  log('S6 compare', JSON.stringify(await L.compareShown(page)));
  await L.setRow(page, 0, { op: 'startsWith', value: 'web' });
  const e6b = await L.expected(page, { join: 'and', items: [{ col: 'memo', op: 'startsWith', value: 'web' }] });
  log('S6b expected', JSON.stringify(e6b));
  log('S6b apply', JSON.stringify(await L.applyAndMeasure(page)));
  log('S6b compare', JSON.stringify(await L.compareShown(page)));

  log('calls total', await page.evaluate(() => window.__af3.filterCalls.length), 'stateCalls', await page.evaluate(() => window.__af3.stateCalls.length));
  log('LOGS\n' + logs.filter((l) => !l.includes('[vite]') && !l.includes('DevTools')).join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
