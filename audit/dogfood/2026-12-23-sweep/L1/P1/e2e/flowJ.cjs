// 差分の表示: 右クリックで行を消す・挿入 → 下部バーと ▲ ▼
const { open, shot, cellBox, clickCell, changes } = require('./lib.cjs');
const barText = (page) => page.evaluate(() => [...document.querySelectorAll('[data-testid="orders-main"] .ssg-bar-chip--diff, [data-testid="orders-main"] .ssg-bar-chip')].map((e) => e.textContent).join(' | '));
const active = (page) => page.evaluate(() => { const s = window.__app.main().getSelectionRanges(); return JSON.stringify(s.map((x) => x.range ? [x.range.start, x.range.end] : x)); });
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await page.evaluate(() => { window.__app.setEditMode('cell'); window.__app.setViewMode('diff'); });
  await page.waitForTimeout(800);
  // 値の変更
  await clickCell(page, 'L000003', 'qty'); await page.keyboard.type('5'); await page.keyboard.press('Enter');
  // L000006 を右クリック → 行を削除
  const b = await cellBox(page, 'L000006', 'customer');
  await page.mouse.click(b.x + 20, b.y + 10, { button: 'right' });
  await page.waitForTimeout(300);
  const items = await page.locator('[role="menuitem"]').allTextContents();
  console.log('menu', JSON.stringify(items));
  await page.locator('[role="menuitem"]', { hasText: '行を削除' }).first().click();
  await page.waitForTimeout(400);
  // L000008 の上に行を挿入
  const c = await cellBox(page, 'L000008', 'customer');
  await page.mouse.click(c.x + 20, c.y + 10, { button: 'right' });
  await page.waitForTimeout(300);
  await page.locator('[role="menuitem"]', { hasText: '上に行を挿入' }).first().click();
  await page.waitForTimeout(500);
  console.log('changes', JSON.stringify(await changes(page)));
  console.log('bar', await barText(page));
  await shot(page, 'J1-diff');
  // ▲ ▼ を回る
  await clickCell(page, 'L000001', 'orderNo');
  for (let i = 0; i < 5; i++) {
    await page.locator('[data-testid="orders-main"] .ssg-bar-diff-nav-btn').nth(1).click();
    await page.waitForTimeout(250);
    const live = await page.evaluate(() => [...document.querySelectorAll('[data-testid="orders-main"] [aria-live="polite"]')].map((e) => e.textContent).filter(Boolean).join('/'));
    console.log('next', i, await active(page), live);
  }
  await shot(page, 'J2-nav');
  // 消した行の上で ↓
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
