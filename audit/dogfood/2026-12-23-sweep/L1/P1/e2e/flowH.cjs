// Mantine の Modal の中の表: ポップアップと Esc
const { open, shot, cellBox, clickCell } = require('./lib.cjs');
const modalOpen = (page) => page.evaluate(() => !!document.querySelector('.mantine-Modal-content'));
const popups = (page) => page.evaluate(() => [...document.querySelectorAll('.ssg-popover, .ssg-context-menu, [role="menu"], [role="listbox"], .ssg-find-bar, .ssg-note-editor, [class*="calendar"]')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => (e.className.baseVal ?? e.className).toString().split(' ')[0] + (e.closest('.mantine-Modal-inner') ? '@modal' : '@outside')));
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await page.evaluate(() => window.__app.setEditMode('cell'));
  await page.locator('[data-testid="open-modal"]').click();
  await page.locator('[data-testid="orders-modal"] .ssg-root').waitFor();
  await page.waitForTimeout(800);
  const W = 'modal';
  const step = async (name, openFn, escCount = 1) => {
    await openFn();
    await page.waitForTimeout(500);
    const p1 = await popups(page);
    await shot(page, 'H-' + name);
    for (let i = 0; i < escCount; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); } await page.waitForTimeout(500); { }
    const p2 = await popups(page);
    const m = await modalOpen(page);
    console.log(name, 'popups open:', JSON.stringify(p1), 'after Esc:', JSON.stringify(p2), 'modal:', m);
    if (!m) { await page.locator('[data-testid="open-modal"]').click(); await page.locator('[data-testid="orders-modal"] .ssg-root').waitFor(); await page.waitForTimeout(600); }
  };
  // 範囲の中の右クリック → Esc → Esc(範囲が解けて、モーダルは残る?)
  await step('ctx-in-range-esc2', async () => {
    const a = await cellBox(page, 'L000004', 'customer', W); const b = await cellBox(page, 'L000006', 'orderDate', W);
    await page.mouse.move(a.x + 10, a.y + 10); await page.mouse.down(); await page.mouse.move(b.x + 10, b.y + 10, { steps: 4 }); await page.mouse.up();
    await page.mouse.click(a.x + 20, a.y + 10, { button: 'right' });
  }, 2);
  await step('ctx-outside-range-esc2', async () => {
    const a = await cellBox(page, 'L000004', 'customer', W); const b = await cellBox(page, 'L000006', 'orderDate', W);
    await page.mouse.move(a.x + 10, a.y + 10); await page.mouse.down(); await page.mouse.move(b.x + 10, b.y + 10, { steps: 4 }); await page.mouse.up();
    const c = await cellBox(page, 'L000009', 'qty', W);
    await page.mouse.click(c.x + 20, c.y + 10, { button: 'right' });
  }, 2);
  await step('editing-esc', async () => { await clickCell(page, 'L000004', 'note', {}, W); await page.keyboard.press('F2'); await page.keyboard.type('abc'); }, 1);
  await step('editing-esc2', async () => { await clickCell(page, 'L000004', 'note', {}, W); await page.keyboard.press('F2'); await page.keyboard.type('abc'); }, 2);
  await step('newrow-draft-esc', async () => { await page.locator('[data-testid="orders-modal"]').getByRole('button', { name: '行を追加' }).click(); await page.waitForTimeout(200); await page.keyboard.type('SO-1'); await page.keyboard.press('Enter'); }, 1);
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
