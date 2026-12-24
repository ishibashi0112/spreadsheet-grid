const { open, ok, done } = require('./lib.cjs');
(async () => {
  const g = await open(); const { page } = g; await page.locator('button', { hasText: '工程' }).first().click(); await g.wait(400); await page.locator('label', { hasText: '平ら' }).click(); await g.wait(300);
  const R = () => page.evaluate(() => window.__plan.rows); const row = async (id) => (await R()).find((r) => r.id === id);
  const ch = () => page.evaluate(() => { const c = window.__plan.grid.current.getChanges(); return { rows: c.rows.map((r) => [r.rowKey, r.columnKeys.join()]), a: c.added.length, d: c.removed.map((r) => r.rowKey) }; });
  const tool = (n, i) => page.evaluate(([n, i]) => window.__plan.agentTools.execute('plan_' + n, i), [n, i]);
  const undo = async (n = 1) => { await page.evaluate(() => window.__plan.grid.current.focus()); await g.key('Control+z', n); };
  const c = (id, col) => g.cell(id, col); const start = await R(); const same = async () => JSON.stringify(await R()) === JSON.stringify(start);
  const inp = () => page.evaluate(() => document.querySelectorAll('.ssg-root input').length);
  await c('P3-1', 'name').dblclick(); await g.wait(200); await page.keyboard.press('Control+a'); await page.keyboard.insertText('打ちかけ'); console.log('入力欄', await inp());
  console.log('消す(編集中の行)', JSON.stringify(await tool('delete_rows', { rowKeys: ['P3-1'] }))); await g.wait(200); console.log(' ', JSON.stringify(await row('P3-1')), '入力欄', await inp(), JSON.stringify(await ch())); await g.shot('plan2-del'); await undo(1); console.log('  undo1', JSON.stringify(await row('P3-1')), JSON.stringify(await ch())); await undo(3); ok('最初', await same(), await ch());
  await c('P3-1', 'name').dblclick(); await g.wait(200); await page.keyboard.press('Control+a'); await page.keyboard.insertText('打ちかけ');
  const ad = await tool('add_rows', { rows: [{ cells: [{ column: 'name', value: 'AI 上' }, { column: 'owner', value: '佐藤' }] }], before: 'P1', after: null }); await g.wait(200); console.log('足す(上に。編集中)', JSON.stringify(ad)); await page.keyboard.insertText('続き'); await g.key('Enter'); await g.wait(200); ok('編集はその行のまま', (await row('P3-1')).name === '打ちかけ続き', [await row('P3-1'), await ch()]); ok('足した行の担当', (await R())[0].owner?.name === '佐藤', (await R())[0]); await undo(2); ok('最初 2', await same(), await ch());
  const b = await tool('add_rows', { rows: [{ cells: [{ column: 'owner', value: '佐藤' }] }], before: null, after: null }); await g.wait(150); console.log('名前なしで足す', JSON.stringify(b)); if (!(await same())) await undo(1); ok('最初 3', await same());
  // 編集中に外から差し替わる(同じ行の別の列)/ 右クリック / 検索を開く
  await c('P2-1', 'name').dblclick(); await g.wait(200); await page.keyboard.press('Control+a'); await page.keyboard.insertText('検索の前'); await page.keyboard.press('Control+f'); await g.wait(200); console.log('Ctrl+F の後', (await row('P2-1')).name, await page.locator('.my-find').count()); await g.key('Escape'); await g.key('Escape'); await undo(1); ok('最初 4', await same(), await ch());
  // 行の編集の中でカレンダー(renderCalendarDay)
  await c('P2-1', 'start').dblclick(); await g.wait(300); await g.shot('plan2-cal'); await page.locator('.closed-dot, .ssg-dp-day').nth(12).click(); await g.wait(120); console.log('日を選んだ後の入力欄', await inp()); await g.key('Enter'); await g.wait(200); console.log(' ', JSON.stringify(await row('P2-1'))); await undo(1); ok('最初 5', await same(), await ch());
  await done(g);
})().catch((e) => { console.log(e); process.exit(1); });
