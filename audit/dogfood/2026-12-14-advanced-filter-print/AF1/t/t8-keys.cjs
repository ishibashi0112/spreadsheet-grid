const { open, counts, viewIds, logs, clearLog, active } = require('./lib.cjs');
const { rowSel, cmp, ui } = require('./common.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open();
  const g = (fn, arg) => page.evaluate(fn, arg);
  const cdp = await page.context().newCDPSession(page);
  await clearLog(page);
  // キーボードだけ: 表のセルから Alt+↓ で列メニュー? ここではボタン → openAdvancedFilter
  await page.click('[data-testid=open-adv]'); await page.waitForTimeout(400);
  const steps = [];
  const note = async (s) => steps.push(`${s} => ${await active(page)}`);
  await note('open');
  await page.keyboard.press('Enter'); await page.waitForTimeout(200); await note('Enter on +条件');
  await page.keyboard.press('Shift+Tab'); await note('S-Tab');
  await page.keyboard.press('Shift+Tab'); await note('S-Tab');
  await page.keyboard.press('Shift+Tab'); await note('S-Tab');
  await page.keyboard.press('Shift+Tab'); await note('S-Tab');
  // 列の select にいるはず。キーで「備考」を選ぶ(ArrowDown を繰り返す)
  for (let i = 0; i < 11; i++) await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(200);
  console.log('col value', await page.$eval(rowSel(0, 'select.ssg-advanced-filter-column'), (s) => s.value));
  await page.keyboard.press('Tab'); await note('Tab to operator');
  await page.keyboard.press('Tab'); await note('Tab to value');
  // IME 変換中の Enter
  await cdp.send('Input.imeSetComposition', { text: 'きゅうぎ', selectionStart: 4, selectionEnd: 4 });
  await page.waitForTimeout(100);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  console.log('after Enter during composition: filters logs', (await logs(page, 'filters')).length, 'value', await page.$eval(rowSel(0, 'input'), (i) => i.value), (await ui(page)).status);
  await cdp.send('Input.insertText', { text: '急ぎ' });
  await page.waitForTimeout(200);
  console.log('after commit value', await page.$eval(rowSel(0, 'input'), (i) => i.value), 'filters logs', (await logs(page, 'filters')).length, (await ui(page)).status);
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  console.log('after plain Enter in value: filters logs', (await logs(page, 'filters')).length, 'shown', (await counts(page)).shown, await active(page), (await ui(page)).status);
  // Tab で 適用 まで
  for (let i = 0; i < 8; i++) { await page.keyboard.press('Tab'); await note(`Tab ${i}`); }
  console.log(steps.join('\n'));
  await page.screenshot({ path: '../shots/t8-keys.png' });
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
