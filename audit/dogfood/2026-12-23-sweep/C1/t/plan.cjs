const { open, ok, done } = require('./lib.cjs');
(async () => {
  const g = await open(); const { page } = g; await page.locator('button', { hasText: '工程' }).first().click(); await g.wait(500);
  const R = () => page.evaluate(() => window.__plan.rows); const row = async (id) => (await R()).find((r) => r.id === id);
  const ch = () => page.evaluate(() => { const c = window.__plan.grid.current.getChanges(); return { rows: c.rows.map((r) => [r.rowKey, r.columnKeys.join()]), a: c.added.map((r) => r.rowKey), d: c.removed.map((r) => r.rowKey) }; });
  const tool = (n, i) => page.evaluate(([n, i]) => window.__plan.agentTools.execute('plan_' + n, i), [n, i]);
  const undo = async (n = 1) => { await page.evaluate(() => window.__plan.grid.current.focus()); await g.key('Control+z', n); };
  const ev = (t) => page.evaluate((t) => window.__plan.events.filter((e) => e.type === t).length, t);
  const start = await R(); const same = async () => JSON.stringify(await R()) === JSON.stringify(start);
  const c = (id, col) => g.cell(id, col);
  // 1 行の編集: 名前→担当→日付→費用→保存
  await c('P1-1', 'name').dblclick(); await g.wait(200); await page.keyboard.press('Control+a'); await page.keyboard.insertText('作業 改'); await g.key('Tab'); await page.keyboard.press('Alt+ArrowDown'); await g.wait(150); await g.shot('plan-edit'); await g.key('ArrowDown'); await g.key('Enter'); await g.wait(100);
  console.log('担当を選んだ後の状態', await page.evaluate(() => [document.activeElement?.closest('[data-ssg-col-key]')?.dataset.ssgColKey, document.activeElement?.tagName]), await ev('rows'));
  const editing = (await ev('editStop')) === 0; ok('Enter で候補を選んでも行の編集が続くか(参考)', true, editing); console.log('  続いている', editing);
  if (editing) { await g.key('Enter'); await g.wait(150); }
  let r = await row('P1-1'); ok('1 行の保存 = onRowsChange 1 回・担当は {id,name}', r.name === '作業 改' && r.owner?.name && (await ev('rows')) === 1, [r, await ev('rows')]); console.log('  ', JSON.stringify(r), JSON.stringify(await ch()));
  await undo(); ok('undo 1 回で行ごと戻る', await same(), await row('P1-1'));
  // 2 validateRow に落ちる
  await c('P2-2', 'end').dblclick(); await g.wait(200); await page.keyboard.press('Control+a'); await page.keyboard.type('2026-11-01'); await g.key('Tab'); await c('P3', 'name').click(); await g.wait(200); ok('通らない行は留まる', (await row('P2-2')).end === '2026-12-12', await row('P2-2')); await g.shot('plan-invalid'); await g.key('Escape'); await g.key('Escape'); ok('Esc で取消', await same());
  // 3 行の編集中に AI が書く
  await c('P2-1', 'name').dblclick(); await g.wait(200); await page.keyboard.press('Control+a'); await page.keyboard.insertText('人の名前');
  const res = await tool('set_cells', { edits: [{ rowKey: 'P2-1', column: 'cost', value: 777 }, { rowKey: 'P2-2', column: 'owner', value: '渡辺' }] }); console.log('  編集中の AI', JSON.stringify(res)); await g.wait(150);
  await g.shot('plan-ai'); console.log('  まだ編集中か', await page.evaluate(() => document.activeElement?.value ?? document.activeElement?.className)); await page.evaluate(() => window.__plan.grid.current.stopRowEdit()); await g.wait(200);
  r = await row('P2-1'); console.log('  保存後', JSON.stringify(r)); ok('人の名前が残る', r.name === '人の名前', r); ok('AI の費用が残る(書けたと答えたなら)', res.written < 2 || r.cost === 777, [res, r]); ok('ほかの行の担当', (await row('P2-2')).owner?.name === '渡辺', await row('P2-2'));
  await undo(3); ok('undo で最初', await same(), await ch()); ok('未保存 0', JSON.stringify(await ch()) === '{"rows":[],"a":[],"d":[]}', await ch());
  // 4 編集中の行を AI が消す / 親を消す
  await c('P3-1', 'name').dblclick(); await g.wait(200); await page.keyboard.insertText('X'); const del = await tool('delete_rows', { rowKeys: ['P3-1'] }); await g.wait(200); console.log('  編集中の行を消す', JSON.stringify(del), JSON.stringify(await row('P3-1')), JSON.stringify(await ch()), await page.evaluate(() => document.querySelectorAll('.ssg-body-row input').length)); await g.shot('plan-del');
  await undo(3); ok('消した後 undo で最初', await same(), [await ch(), await row('P3-1')]);
  const d2 = await tool('delete_rows', { rowKeys: ['P4'] }); await g.wait(200); console.log('  親を消す', JSON.stringify(d2), (await R()).filter((r) => r.id.startsWith('P4')).map((r) => r.id).join(), '見える行', await page.evaluate(() => [...new Set([...document.querySelectorAll('.ssg-body-row')].map((r) => r.dataset.rowKey))].join())); await undo(); ok('親の削除を戻す', await same());
  // 5 行の貼り付け(コピー元はオブジェクトの列)
  await c('P1-2', 'owner').click(); await g.key('Control+c'); await g.wait(200); console.log('  コピー', await g.readClip()); await c('P2-3', 'owner').click(); await g.key('Control+v'); await g.wait(200); r = await row('P2-3'); ok('担当の貼り付け', r.owner?.id && r.owner.team, r.owner); await undo(); ok('戻す', await same());
  await c('P1-1', 'end').click(); await g.clip('2020-01-01'); await g.key('Control+v'); await g.wait(200); r = await row('P1-1'); console.log('  validateRow に落ちる貼り付け', r.end); await g.key('Escape'); await undo(); 
  // 6 足す(ツリーの子)
  const ad = await tool('add_rows', { rows: [{ cells: [{ column: 'name', value: 'AI の作業' }, { column: 'owner', value: '佐藤' }, { column: 'cost', value: 10 }] }], before: null, after: 'P1-2' }); await g.wait(200); console.log('  足す', JSON.stringify(ad), JSON.stringify((await R()).find((r) => r.name === 'AI の作業')));
  const nid = ad.rowKeys?.[0]; if (nid) { await page.evaluate((k) => window.__plan.grid.current.revealRow(k), nid); await g.wait(200); await c(nid, 'name').dblclick(); await g.wait(200); await page.keyboard.press('Control+a'); await page.keyboard.insertText('人が直す'); await g.key('Enter'); await g.wait(200); ok('足した行を人が直す', (await row(nid)).name === '人が直す' && (await row(nid)).owner?.name === '佐藤', await row(nid)); await undo(); ok('undo 1 = AI の作業', (await row(nid)).name === 'AI の作業'); await undo(); ok('undo 2 = 最初', await same(), await ch()); }
  const adBad = await tool('add_rows', { rows: [{ cells: [{ column: 'owner', value: '佐藤' }] }], before: null, after: null }); await g.wait(150); console.log('  名前の無い行', JSON.stringify(adBad)); if (!(await same())) await undo(); ok('戻る', await same());
  // 7 閉じる・平ら・行の編集のまま切り替え
  await c('P1-1', 'name').dblclick(); await g.wait(150); await page.keyboard.press('Control+a'); await page.keyboard.insertText('閉じる前'); await page.locator('button', { hasText: 'すべて閉じる' }).click(); await g.wait(250); console.log('  閉じた後', (await row('P1-1')).name, JSON.stringify(await ch())); await g.shot('plan-closed'); await page.locator('button', { hasText: 'すべて開く' }).click(); await g.wait(200); 
  await c('P1-1', 'name').dblclick(); await g.wait(150); await page.keyboard.press('Control+a'); await page.keyboard.insertText('平らの前'); await page.locator('label', { hasText: '平ら' }).click(); await g.wait(300); console.log('  平らにした後', (await row('P1-1')).name); await undo(3); ok('最後に最初へ', await same(), await ch());
  // 8 平らな表で Tab を回す
  await c('P1-1', 'name').dblclick(); await g.wait(150); const seq = []; for (let i = 0; i < 8; i++) { await g.key('Tab'); seq.push(await page.evaluate(() => { const a = document.activeElement; return a?.closest('[data-ssg-col-key]')?.dataset.ssgColKey ?? a?.innerText ?? a?.className; })); } console.log('  Tab の順', seq.join(' → ')); await g.key('Escape'); await g.key('Escape'); ok('変わらない', await same());
  await done(g);
})().catch((e) => { console.log(e); process.exit(1); });
