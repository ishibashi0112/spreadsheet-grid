// キーボードだけで: セル → 列メニュー → フィルターを管理… → 組み立て → 適用 → チップへ
const { open } = require('./lib.cjs');
const L = require('./aflib.cjs');
const log = (...a) => console.log(...a);
const focus = (page) => page.evaluate(() => {
  const a = document.activeElement;
  if (!a) return null;
  const lab = a.getAttribute('aria-label');
  const grp = a.closest('[role="group"]');
  return `${a.tagName.toLowerCase()}${a.className ? '.' + String(a.className).split(' ')[0] : ''}${lab ? '[' + lab + ']' : ''} "${(a.tagName === 'SELECT' ? a.value : a.textContent || a.value || '').slice(0, 24)}"${grp ? ' in ' + grp.getAttribute('aria-label') : ''}`;
});

(async () => {
  const { browser, page, logs } = await open('fail=0');
  const cdp = await page.context().newCDPSession(page);
  const cell = page.locator('.ssg-body-cell').nth(12);
  await cell.click();
  log('start', await focus(page));
  await page.keyboard.press('Alt+ArrowDown');
  await page.waitForTimeout(300);
  // フィルターを管理… は 5 番目
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('ArrowDown');
  log('menu', await focus(page));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  log('panel opened', await focus(page));
  const seq = [];
  for (let i = 0; i < 12; i += 1) {
    await page.keyboard.press('Tab');
    seq.push(await focus(page));
  }
  log('tab order\n  ' + seq.join('\n  '));
  // 「+ 条件」まで戻る
  for (let i = 0; i < 20; i += 1) {
    const f = await focus(page);
    if (f.includes('+ 条件')) break;
    await page.keyboard.press('Shift+Tab');
  }
  log('at', await focus(page));
  // 外のつなぎは Shift+Tab で select へ → いずれか
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  log('after Enter on +条件', await focus(page), 'rows', await page.locator('[data-ssg-advanced-filter-row]').count());
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  log('after 2nd Enter', await focus(page), 'rows', await page.locator('[data-ssg-advanced-filter-row]').count());
  // 新しい行へ: Shift+Tab で戻りながら記録
  const back = [];
  for (let i = 0; i < 9; i += 1) {
    await page.keyboard.press('Shift+Tab');
    back.push(await focus(page));
  }
  log('shift-tab order\n  ' + back.join('\n  '));
  // 一番上の外のつなぎ select にいるはず → ArrowDown で「いずれか」
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(100);
  log('join', await page.locator(`${L.AF} .ssg-advanced-filter-top select`).inputValue(), await focus(page));
  // Tab で条件 1 の列 select へ → 部門 (ArrowDown ×2: id→date→dept)
  await page.keyboard.press('Tab');
  log('cond1 col?', await focus(page));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(200);
  log('cond1 col', await focus(page));
  await page.keyboard.press('Tab'); // operator
  log('->', await focus(page));
  await page.keyboard.press('Tab'); // × or choices?
  log('->', await focus(page));
  await page.keyboard.press('Tab');
  log('->', await focus(page));
  // 営業部 にいるはず → Space
  await page.keyboard.press('Space');
  await page.waitForTimeout(100);
  log('pressed', await focus(page), await page.locator('[data-ssg-advanced-filter-row] .ssg-advanced-filter-choice[aria-pressed="true"]').allTextContents());
  // 条件 2 の列へ Tab で進む
  let guard = 0;
  while (!(await focus(page)).includes('[列]') && guard++ < 15) await page.keyboard.press('Tab');
  log('cond2 col', await focus(page));
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('ArrowDown'); // id→date→dept→account→memo→amount
  await page.waitForTimeout(200);
  log('cond2 col', await focus(page));
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  log('value?', await focus(page));
  // IME: 変換中の Enter で適用しないか(全角の数字)
  await cdp.send('Input.imeSetComposition', { selectionStart: 6, selectionEnd: 6, text: '３００００' });
  await page.waitForTimeout(100);
  await page.keyboard.press('Enter'); // 変換中の Enter(Playwright の press は keyCode 229 にならないので CDP で)
  await page.waitForTimeout(300);
  log('after Enter during composition: shown', await page.evaluate(() => window.__af3.grid.getRowCounts().shown), 'calls', await page.evaluate(() => window.__af3.filterCalls.length));
  await cdp.send('Input.insertText', { text: '３０００００' });
  await page.waitForTimeout(200);
  log('value', await page.locator('[data-ssg-advanced-filter-row]').nth(1).locator('input').inputValue(), 'state', await page.locator('.ssg-advanced-filter-state').textContent());
  // 変換を確定したあとの Enter
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
  log('after Enter (committed): shown', await page.evaluate(() => window.__af3.grid.getRowCounts().shown), 'calls', await page.evaluate(() => window.__af3.filterCalls.length), await focus(page));
  // 適用ボタンまで Tab
  guard = 0;
  while (!(await focus(page)).includes('適用') && guard++ < 15) await page.keyboard.press('Tab');
  log('at apply', await focus(page));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
  log('applied: shown', await page.evaluate(() => window.__af3.grid.getRowCounts().shown), 'calls', await page.evaluate(() => window.__af3.filterCalls.length), await focus(page));
  await L.expected(page, { join: 'or', items: [{ col: 'dept', op: 'anyOf', values: ['営業部'] }, { col: 'amount', op: '>=', value: 300000 }] });
  log('compare', JSON.stringify(await L.compareShown(page)));
  // Esc で閉じる → フォーカスは?
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  log('after Esc', await focus(page));
  // チップへ: Shift+Tab / Tab で探す
  const order = [];
  for (let i = 0; i < 10; i += 1) {
    await page.keyboard.press('Shift+Tab');
    const f = await focus(page);
    order.push(f);
    if (f.includes('詳細')) break;
  }
  log('to chip\n  ' + order.join('\n  '));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  log('chip enter ->', await focus(page), 'panel', await page.locator('.ssg-toolpanel').count());
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  log('after Esc', await focus(page));
  // チップの × をキーボードで
  guard = 0;
  while (!(await focus(page)).includes('外す') && guard++ < 6) await page.keyboard.press('Tab');
  log('at chip x', await focus(page));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
  log('after chip x', await focus(page), 'shown', await page.evaluate(() => window.__af3.grid.getRowCounts().shown));
  await page.keyboard.press('Tab');
  log('next tab', await focus(page));
  log('LOGS\n' + logs.filter((l) => !l.includes('[vite]') && !l.includes('DevTools')).join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
