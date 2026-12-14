// 隠した列 / 列を消す・キーボードだけ・IME
const L = require('./lib.cjs');
const out = [];
const rec = (k, v) => { out.push([k, v]); console.log(k, typeof v === 'string' ? v : JSON.stringify(v)); };
(async () => {
  const { browser, page, logs } = await L.open(`http://127.0.0.1:5815/?fail=0`);
  await page.waitForSelector('.ssg-root', { timeout: 20000 });
  await L.sleep(500);
  const all = await L.rows(page);
  const rows = page.locator('[data-ssg-advanced-filter-row]');
  // ── 隠した列の条件
  await page.evaluate(() => window.__grid.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'note', filter: { kind: 'text', value: '錆' } }] } } }));
  await page.evaluate(() => window.__setColumns(window.__columns().map((c) => (c.key === 'note' ? { ...c, visible: false } : c))));
  await L.sleep(400);
  rec('hidden.headers', await page.evaluate(() => [...document.querySelectorAll('.ssg-root [role=columnheader]')].map((e) => e.textContent.trim()).filter(Boolean).join(',')));
  rec('hidden.view', { n: (await L.viewKeys(page)).length, expected: all.filter((r) => r.note.includes('錆')).length });
  rec('hidden.chip', await page.evaluate(() => document.querySelector('.ssg-filter-chip--advanced')?.innerText.replace(/\s+/g, ' ')));
  await page.evaluate(() => window.__grid.openAdvancedFilter());
  await L.sleep(400);
  rec('hidden.row0.cols', await rows.nth(0).locator('.ssg-advanced-filter-column option').allTextContents());
  await page.click('.ssg-advanced-filter > .ssg-advanced-filter-add >> text=+ 条件');
  rec('hidden.newrow.cols', await rows.nth(1).locator('.ssg-advanced-filter-column option').allTextContents());
  await page.screenshot({ path: '../shots/s4-hidden.png' });
  await page.locator('.ssg-toolpanel .ssg-popover-close').click();
  // 列を消す
  const c0 = await L.logCounts(page);
  await page.evaluate(() => window.__setColumns(window.__columns().filter((c) => c.key !== 'note')));
  await L.sleep(400);
  rec('removed.filters', await L.af(page));
  rec('removed.view', (await L.viewKeys(page)).length);
  rec('removed.counts', { before: c0, after: await L.logCounts(page) });
  rec('removed.chip', await page.evaluate(() => document.querySelector('.ssg-filter-chip--advanced')?.innerText.replace(/\s+/g, ' ') ?? null));
  await page.evaluate(() => window.__setColumns(window.__columns().concat([])));
  // 戻す
  await page.evaluate(() => location.reload());
  await page.waitForSelector('.ssg-root', { timeout: 20000 });
  await L.sleep(600);
  // ── キーボードだけ: セル → Alt+↓ の列メニュー
  const col = await page.evaluate(() => window.__grid.getColIndex('location'));
  await page.evaluate((c) => { window.__grid.selectCell(2, c); window.__grid.focus(); }, col);
  await page.keyboard.press('Alt+ArrowDown');
  await L.sleep(400);
  rec('kb.menu', await page.evaluate(() => [...document.querySelectorAll('[role=menu] [role^=menuitem]')].map((e) => e.textContent.trim())));
  // 上部バーの「絞り込み」から開けるか
  rec('kb.topbarFilterChip', await page.evaluate(() => { const b = [...document.querySelectorAll('.ssg-root button')].find((e) => /絞り込み/.test(e.textContent)); return b ? b.outerHTML.slice(0, 300) : null; }));
  await page.keyboard.press('Escape');
  // アプリのボタンへ Tab で行き、Enter
  await page.focus('[data-test=sample]');
  await page.keyboard.press('Shift+Tab');
  rec('kb.focusBtn', await L.active(page));
  await page.keyboard.press('Enter');
  await L.sleep(600);
  const trace = [];
  const step = async (key) => { await page.keyboard.press(key); await L.sleep(120); trace.push(`${key} → ${await L.active(page)}`); };
  trace.push(`open → ${await L.active(page)}`);
  await step('Enter'); // + 条件
  await step('Tab');
  await step('Tab');
  await step('Shift+Tab');
  await step('Shift+Tab');
  rec('kb.trace1', trace);
  // 列の選択へ移す
  const sel = rows.nth(0).locator('.ssg-advanced-filter-column');
  await sel.focus();
  // キーで「場所」へ(ArrowDown 2 回)
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
  await L.sleep(200);
  rec('kb.colValue', await sel.inputValue());
  const trace2 = [];
  const step2 = async (key) => { await page.keyboard.press(key); await L.sleep(120); trace2.push(`${key} → ${await L.active(page)}`); };
  await step2('Tab'); // 条件
  await step2('Tab'); // 候補 1
  await step2('Tab');
  await step2('Tab');
  await step2('Tab');
  await step2('Space'); // 押す
  rec('kb.pressed', await rows.nth(0).locator('.ssg-advanced-filter-choice[aria-pressed=true]').allTextContents());
  for (let i = 0; i < 8; i++) await step2('Tab');
  rec('kb.trace2', trace2);
  // 適用まで Tab で
  let guard = 0;
  while (guard++ < 15) { const a = await L.active(page); if (/apply/.test(a)) break; await page.keyboard.press('Tab'); }
  rec('kb.atApply', await L.active(page));
  await page.keyboard.press('Enter');
  await L.sleep(400);
  rec('kb.applied', await L.af(page));
  rec('kb.afterApplyActive', await L.active(page));
  await page.keyboard.press('Escape');
  await L.sleep(300);
  rec('kb.afterEsc', { active: await L.active(page), panel: await page.locator('.ssg-toolpanel').count() });
  // ── IME: 値の欄で変換中の Enter で適用しないか
  await page.evaluate(() => window.__grid.openAdvancedFilter());
  await L.sleep(400);
  await page.click('.ssg-advanced-filter > .ssg-advanced-filter-add >> text=+ 条件');
  const r1 = rows.nth(1);
  await r1.locator('.ssg-advanced-filter-column').selectOption('note');
  await r1.locator('.ssg-advanced-filter-input').click();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.imeSetComposition', { selectionStart: 2, selectionEnd: 2, text: 'いおん' });
  await L.sleep(100);
  await cdp.send('Input.imeSetComposition', { selectionStart: 2, selectionEnd: 2, text: '異音' });
  const c1 = await L.logCounts(page);
  await page.keyboard.press('Enter');
  await L.sleep(300);
  rec('ime.duringComposition', { counts: await L.logCounts(page), before: c1, state: await L.draftState(page), value: await r1.locator('.ssg-advanced-filter-input').inputValue() });
  await cdp.send('Input.insertText', { text: '異音' });
  await L.sleep(100);
  rec('ime.afterCommit.value', await r1.locator('.ssg-advanced-filter-input').inputValue());
  await page.keyboard.press('Enter');
  await L.sleep(400);
  rec('ime.enterAfterCommit', { counts: await L.logCounts(page), state: await L.draftState(page), af: (await L.af(page)).advancedFilter });
  console.log('LOGS\n' + logs.join('\n'));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
