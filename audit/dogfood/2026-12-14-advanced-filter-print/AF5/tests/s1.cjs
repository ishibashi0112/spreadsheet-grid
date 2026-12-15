// 詳細フィルターの基本の流れ(signal / store)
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
  // ── 1. 組み立て: 場所 のどれか 第1工場 または 測定値 以上 80
  await page.click('[data-test=open-af]');
  await L.sleep(600);
  await page.locator('.ssg-advanced-filter-join-select').first().selectOption('or');
  await page.click('.ssg-advanced-filter-add >> text=+ 条件');
  await page.click('.ssg-advanced-filter-add >> text=+ 条件');
  const rows = page.locator('[data-ssg-advanced-filter-row]');
  await rows.nth(0).locator('.ssg-advanced-filter-column').selectOption('location');
  await rows.nth(0).locator('.ssg-advanced-filter-choice', { hasText: '第1工場' }).click();
  await rows.nth(1).locator('.ssg-advanced-filter-column').selectOption('measured');
  await rows.nth(1).locator('.ssg-advanced-filter-input').click();
  await page.keyboard.type('８０', { delay: 30 }); // 全角
  await L.sleep(300);
  rec('1.draft.view', (await L.viewKeys(page)).length);
  rec('1.draft.counts', await L.logCounts(page));
  rec('1.draft.state', await L.draftState(page));
  rec('1.draft.filters', await L.af(page));
  await page.screenshot({ path: `../shots/s1-${MODE}-draft.png` });
  await page.click('.ssg-advanced-filter-apply');
  await L.sleep(400);
  const expected1 = keysOf((r) => r.location === '第1工場' || (r.measured !== null && r.measured >= 80));
  const v1 = await L.viewKeys(page);
  rec('1.applied.view', { n: v1.length, expected: expected1.length, same: L.sameSet(v1, expected1) });
  rec('1.applied.counts', await L.logCounts(page));
  rec('1.applied.filters', await L.af(page));
  rec('1.applied.lastOnFilters', await page.evaluate(() => window.__log.filters.at(-1)));
  rec('1.applied.state', await L.draftState(page));
  rec('1.applied.active', await L.active(page));
  rec('1.chipbar', await page.evaluate(() => document.querySelector('.ssg-root')?.innerText.split('\n').slice(0, 12).join(' / ')));
  await page.screenshot({ path: `../shots/s1-${MODE}-applied.png` });
  // ── 2. 下書きのまま閉じて開き直す
  await page.click('.ssg-advanced-filter-add >> text=+ 条件');
  await rows.nth(2).locator('.ssg-advanced-filter-column').selectOption('equipName');
  await rows.nth(2).locator('.ssg-advanced-filter-input').click();
  await page.keyboard.type('ポンプ');
  await L.sleep(300);
  rec('2.draft.state', await L.draftState(page));
  rec('2.draft.view', (await L.viewKeys(page)).length);
  // パネルを閉じる(×)
  const closeBtn = page.locator('.ssg-toolpanel .ssg-popover-close');
  rec('2.closeBtn', await closeBtn.evaluate((e) => e.outerHTML.slice(0, 200)).catch((e) => String(e)));
  await closeBtn.click();
  await L.sleep(400);
  rec('2.closed.panel', await page.evaluate(() => !!document.querySelector('.ssg-advanced-filter')));
  rec('2.closed.counts', await L.logCounts(page));
  await page.evaluate(() => window.__grid.openAdvancedFilter());
  await L.sleep(500);
  rec('2.reopen.rows', await rows.count());
  rec('2.reopen.value3', await rows.nth(2).locator('.ssg-advanced-filter-input').inputValue().catch(() => null));
  rec('2.reopen.state', await L.draftState(page));
  rec('2.reopen.active', await L.active(page));
  await page.click('.ssg-advanced-filter-revert');
  await L.sleep(300);
  rec('2.revert.rows', await rows.count());
  rec('2.revert.state', await L.draftState(page));
  rec('2.revert.counts', await L.logCounts(page));
  // ── 3. 全体の検索と「かつ」
  const gf = page.locator('.ssg-root input[placeholder*="フィルター"]').first();
  await gf.click();
  await page.keyboard.type('ポンプ', { delay: 20 });
  await L.sleep(1200);
  const expected3 = keysOf((r) => (r.location === '第1工場' || (r.measured !== null && r.measured >= 80)) && r.equipName.includes('ポンプ'));
  const v3 = await L.viewKeys(page);
  rec('3.global.view', { n: v3.length, expected: expected3.length, same: L.sameSet(v3, expected3) });
  rec('3.filters', await L.af(page));
  rec('3.topbar', await page.evaluate(() => document.querySelector('.ssg-root')?.innerText.split('\n').slice(0, 10).join(' / ')));
  // 全体の検索を消す
  await gf.click({ clickCount: 3 });
  await page.keyboard.press('Backspace');
  await L.sleep(1000);
  rec('3.cleared.view', (await L.viewKeys(page)).length);
  // ── 4. チップの × で外す
  const chipHtml = await page.evaluate(() => { const c = [...document.querySelectorAll('.ssg-root *')].find((e) => e.children.length < 6 && /^詳細/.test(e.textContent ?? '') && /chip/.test(e.className)); return c ? c.outerHTML.slice(0, 1200) : 'none'; });
  rec('4.chip', chipHtml);
  const before4 = await L.logCounts(page);
  await page.locator('.ssg-filter-chip--advanced .ssg-filter-chip-clear').click();
  await L.sleep(400);
  rec('4.after.view', (await L.viewKeys(page)).length);
  rec('4.after.filters', await L.af(page));
  rec('4.after.counts', { before: before4, after: await L.logCounts(page) });
  rec('4.after.builderRows', await rows.count());
  rec('4.after.state', await L.draftState(page));
  await page.screenshot({ path: `../shots/s1-${MODE}-after-chipx.png` });
  console.log('LOGS\n' + logs.join('\n'));
  require('fs').writeFileSync(`../s1-${MODE}.json`, JSON.stringify(out, null, 1));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
