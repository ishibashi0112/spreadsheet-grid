// 行単位の編集で種類を替えてから行ごとのエディタの欄へ
const { open, shot, cellBox } = require('./lib.cjs');
const row = (page, id) => page.evaluate((id) => { const r = window.__app.rows().find((r) => r.id === id); return { termKind: r.termKind, termValue: r.termValue }; }, id);
const st = (page) => page.evaluate(() => ({ active: document.activeElement?.getAttribute('aria-label'), tag: document.activeElement?.tagName + ':' + document.activeElement?.getAttribute('type') + ':' + document.activeElement?.getAttribute('role'), strip: document.querySelector('[data-testid="orders-main"] .ssg-row-edit-strip')?.textContent ?? null, lists: [...document.querySelectorAll('[role="listbox"]')].map((e) => e.getAttribute('aria-label') + '=' + [...e.querySelectorAll('[role="option"]')].map((o) => o.textContent).join(',')) }));
(async () => {
  const { browser, page, consoleMsgs } = await open();
  console.log('before', JSON.stringify(await row(page, 'L000010')));
  const b = await cellBox(page, 'L000010', 'termKind');
  await page.mouse.dblclick(b.x + 20, b.y + 10);
  await page.waitForTimeout(400);
  console.log('open termKind', JSON.stringify(await st(page)));
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(150);
  console.log('arrow', JSON.stringify(await st(page)));
  await page.keyboard.press('Tab');
  await page.waitForTimeout(400);
  console.log('tab -> termValue', JSON.stringify(await st(page)));
  await shot(page, 'K5-termValue');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  console.log('esc', JSON.stringify(await st(page)), JSON.stringify(await row(page, 'L000010')));
  // セル単位で: 種類を替えた後に値の欄を開く
  await page.evaluate(() => window.__app.setEditMode('cell'));
  await page.waitForTimeout(300);
  const c = await cellBox(page, 'L000010', 'termKind');
  await page.mouse.click(c.x + 20, c.y + 10);
  await page.evaluate(() => navigator.clipboard.writeText('支払条件'));
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(300);
  console.log('pasted kind', JSON.stringify(await row(page, 'L000010')));
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('F2');
  await page.waitForTimeout(400);
  console.log('cell termValue editor', JSON.stringify(await st(page)));
  await page.keyboard.press('Escape');
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
