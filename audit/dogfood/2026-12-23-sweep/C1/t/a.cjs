const { open, ok, done } = require('./lib.cjs');
(async () => {
  const g = await open(); const { page } = g;
  const act = () => page.evaluate(() => { const h = window.__app.grid.current; const a = h.getActiveCell(); return a && [h.getRowKey(a.row), a.col]; });
  const focusEl = () => page.evaluate(() => { const e = document.activeElement; return e.tagName + '.' + (typeof e.className === 'string' ? e.className : '') + ' ' + (e.getAttribute('aria-label') ?? ''); });
  // 1. date calendar (renderCalendar)
  await g.focus('D-0002', 'due'); await g.key('F2'); await g.wait(400);
  ok('cal 開く', await page.locator('.my-cal').isVisible());
  await g.shot('a-cal');
  let b = await page.locator('.my-cal button[aria-label*="20日"]').first().boundingBox();
  await page.mouse.click(b.x + 5, b.y + 5); await g.wait(200);
  ok('日で確定', (await g.row('D-0002')).due === '2026-02-20', await g.row('D-0002'));
  ok('cal 閉じる', (await page.locator('.my-cal').count()) === 0);
  await g.key('Control+z'); ok('undo', (await g.row('D-0002')).due === '2026-02-08', (await g.row('D-0002')).due);
  await g.key('Control+y'); ok('redo', (await g.row('D-0002')).due === '2026-02-20');
  // drill up → months → year
  await g.key('F2'); await g.wait(300);
  await page.locator('.my-cal header button').nth(1).click(); await g.wait(80); await page.locator('.my-cal header button').nth(1).click(); await g.wait(80);
  await page.locator('.my-cal .grid-cols-3 button', { hasText: '2027' }).click(); await g.wait(80);
  await page.locator('.my-cal .grid-cols-3 button', { hasText: /^5月$/ }).click(); await g.wait(80);
  ok('入力欄にフォーカスのまま', (await focusEl()).startsWith('INPUT'), await focusEl());
  await page.locator('.my-cal button[aria-label="2027年5月9日"]').click(); await g.wait(200);
  ok('年→月→日', (await g.row('D-0002')).due === '2027-05-09', (await g.row('D-0002')).due);
  // 打って
  await g.focus('D-0003', 'due'); await page.keyboard.type('12/24'); await g.wait(300);
  ok('打つと月が動く', (await page.locator('.my-cal header').innerText()).includes('12月'), await page.locator('.my-cal header').innerText());
  await g.key('Enter'); ok('打って確定', (await g.row('D-0003')).due === '2026-12-24');
  await g.focus('D-0003', 'due'); await g.key('F2'); await g.key('Escape'); ok('Esc', (await page.locator('.my-cal').count()) === 0 && (await focusEl()).includes('ssg'), await focusEl());
  await g.key('F2'); await g.wait(200); await page.locator('.my-cal footer button').nth(1).click(); await g.wait(200); ok('クリア', (await g.row('D-0003')).due === null, (await g.row('D-0003')).due);
  // datetime
  await g.focus('D-0002', 'visitAt'); await g.key('F2'); await g.wait(300);
  await page.locator('.my-cal button[aria-label="2027年1月20日"]').click(); await g.wait(150);
  ok('datetime 続ける', (await page.locator('.my-cal').count()) === 1);
  await g.shot('a-dt');
  const time = page.getByRole('textbox', { name: '時刻' }).last(); console.log(await page.getByLabel('時刻').count());
  await page.getByLabel('時刻').last().click(); await page.keyboard.press('Control+a'); await page.keyboard.type('1530'); await g.key('Enter');
  ok('datetime 時刻', (await g.row('D-0002')).visitAt === '2027-01-20T15:30', (await g.row('D-0002')).visitAt);
  // 外側クリック
  await g.focus('D-0002', 'visitAt'); await g.key('F2'); await g.wait(200); await page.locator('.outside').click(); await g.wait(200);
  ok('外で閉じる', (await page.locator('.my-cal').count()) === 0 && (await focusEl()).includes('outside'), await focusEl());
  // renderOption / search select owner
  await g.focus('D-0004', 'owner'); await g.key('F2'); await g.wait(300);
  ok('候補を描く', (await page.locator('.my-option').count()) >= 5, await page.locator('.my-option').count()); await g.shot('a-opt');
  await page.keyboard.insertText('あお'); await g.wait(200); 
  console.log('search', await page.locator('.my-option').allInnerTexts());
  await page.keyboard.press('Control+a'); await page.keyboard.insertText('青'); await g.wait(200); await g.key('Enter');
  ok('検索で確定', (await g.row('D-0004')).owner?.name === '青木' && (await g.row('D-0004')).owner?.team === '西日本', (await g.row('D-0004')).owner);
  await g.key('Control+z'); ok('undo owner', (await g.row('D-0004')).owner?.name === '佐藤', (await g.row('D-0004')).owner);
  // multi
  await g.focus('D-0005', 'tags'); await g.key('F2'); await g.wait(300);
  await page.locator('.my-option', { hasText: '急ぎ' }).click(); await page.locator('.my-option', { hasText: 'リピート' }).click(); await g.wait(100); await g.shot('a-multi'); await g.key('Enter');
  ok('複数', JSON.stringify((await g.row('D-0005')).tags) === '["urgent"]', (await g.row('D-0005')).tags);
  // status select
  await g.focus('D-0006', 'status'); await g.key('F2'); await g.wait(200); await g.key('ArrowDown'); await g.key('Enter'); console.log('status', (await g.row('D-0006')).status);
  // renderCalendarDay
  await page.locator('label', { hasText: '日だけ自前' }).click();
  await g.focus('D-0002', 'due'); await g.key('F2'); await g.wait(300); ok('日だけ', (await page.locator('.closed-dot').count()) > 0); await g.shot('a-day'); await g.key('Escape');
  await page.locator('label', { hasText: '日だけ自前' }).click();
  // context menu renderMenuItem
  await g.cell('D-0005', 'title').click({ button: 'right' }); await g.wait(200);
  ok('右クリックの項目', (await page.locator('.my-item').count()) > 5, await page.locator('.my-item').count()); await g.shot('a-ctx');
  const before = (await g.rows()).length;
  await page.locator('[role=menuitem]', { hasText: '下に行を挿入' }).click(); await g.wait(200);
  ok('下に挿入', (await g.rows()).length === before + 1); console.log(await act());
  await g.key('Control+z'); ok('undo insert', (await g.rows()).length === before);
  await page.locator('label', { hasText: '右クリックも自前' }).click();
  await g.cell('D-0005', 'title').click({ button: 'right' }); await g.wait(200);
  ok('renderMenu', await page.locator('.my-menu').isVisible()); 
  await g.key('ArrowDown'); console.log('f1', await focusEl(), await page.evaluate(() => document.activeElement.textContent)); await g.key('End'); console.log('End', await page.evaluate(() => document.activeElement.textContent)); await g.key('Escape');
  ok('Esc でグリッドへ', (await focusEl()).includes('ssg'), await focusEl());
  // note
  await g.focus('D-0005', 'title'); await g.key('Shift+F2'); await g.wait(400); ok('note', await page.locator('.my-note').isVisible());
  await page.keyboard.insertText('日本語のメモ'); await g.shot('a-note'); await g.key('Tab'); console.log('note tab', await focusEl()); await g.key('Control+Enter'); await g.wait(200);
  ok('メモ保存', (await page.evaluate(() => window.__app.notes)).some((n) => n.rowKey === 'D-0005' && n.text === '日本語のメモ'), await page.evaluate(() => window.__app.notes));
  // find & replace
  await g.focus('D-0001', 'title'); await g.key('Control+h'); await g.wait(300); ok('find bar', await page.locator('.my-find').isVisible());
  await page.keyboard.insertText('保守'); await g.wait(500); console.log('count', await page.locator('.my-find-count').innerText()); await g.shot('a-find');
  const rep = page.locator('.my-find input').nth(1); await rep.click(); await page.keyboard.insertText('点検'); await page.locator('.my-find button', { hasText: 'すべて置換' }).click().catch(async () => console.log(await page.locator('.my-find').innerText()));
  await g.wait(500); console.log('msg', await page.locator('.my-replace-msg').allInnerTexts()); ok('置換', (await g.rows()).every((r) => !r.title.includes('保守')));
  await g.key('Escape'); ok('find 閉', (await page.locator('.my-find').count()) === 0, await focusEl()); await g.key('Control+z'); ok('置換 undo', (await g.rows()).filter((r) => r.title.includes('保守')).length === 15);
  // column menu
  await g.focus('D-0001', 'customer'); await g.key('Alt+ArrowDown'); await g.wait(300); await g.shot('a-colmenu'); console.log((await page.locator('.my-menu').innerText()).replace(/\n/g, '|'));
  await page.locator('.my-menu [role=menuitemradio]', { hasText: '昇順' }).first().click().catch((e) => console.log(e.message.slice(0, 200))); await g.wait(200);
  console.log((await page.evaluate(() => window.__app.grid.current.getState())).sorts ?? Object.keys(await page.evaluate(() => window.__app.grid.current.getState())));
  // custom filter
  await page.evaluate(() => window.__app.grid.current.applyState({ sorts: [] }));
  await page.locator('[data-ssg-header-filter-key="rank"]').click(); await g.wait(400); await g.shot('a-rank'); await page.locator('.my-chips button', { hasText: 'A' }).click(); await g.wait(200);
  const cnt = await page.evaluate(() => window.__app.grid.current.getRowCounts()); const exp = (await g.rows()).filter((r) => r.customer?.rank === 'A').length; ok('rank 絞り込み', cnt.shown === exp, { cnt, exp });
  await g.key('Escape'); console.log(await focusEl());
  await g.focus((await g.rows()).find((r) => r.customer?.rank === 'A').id, 'score'); await g.key('Alt+ArrowDown'); await g.wait(200); await page.locator('.my-menu [role=menuitem]', { hasText: 'フィルター' }).first().click(); await g.wait(300);
  ok('score 画面', await page.locator('.my-score').isVisible()); await page.locator('.my-score input').first().focus(); await g.key('ArrowRight', 40); await g.shot('a-score');
  await page.locator('.my-score button', { hasText: '適用' }).click(); await g.wait(200);
  const cnt2 = await page.evaluate(() => window.__app.grid.current.getRowCounts()); const exp2 = (await g.rows()).filter((r) => r.customer?.rank === 'A' && r.score >= 40).length; ok('score 絞り込み', cnt2.shown === exp2, { cnt2, exp2 });
  await g.shot('a-end');
  await done(g);
})().catch((e) => { console.log(e); process.exit(1); });
