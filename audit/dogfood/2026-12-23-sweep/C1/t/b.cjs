const { open, ok, done } = require('./lib.cjs');
const shapeOk = (rows) => rows.filter((r) => !((r.owner === null || (r.owner && r.owner.id && r.owner.name && r.owner.team)) && (r.customer === null || (r.customer?.id && r.customer?.name && r.customer?.rank)) && (r.partner === null || (r.partner?.id && r.partner?.name)) && Array.isArray(r.tags) && r.tags.every((t) => ['urgent','new','repeat','export'].includes(t)) && (r.qty === null || typeof r.qty === 'number') && typeof r.done === 'boolean' && ['lead','quote','won','lost'].includes(r.status)));
(async () => {
  const g = await open(); const { page } = g;
  const orig = JSON.stringify(await g.rows());
  const undoAll = async (label) => { for (let i = 0; i < 12; i++) await page.keyboard.press('Control+z'); await g.wait(200); const now = JSON.stringify(await g.rows()); ok(label + ': 全部戻す', now === orig, (await g.rows()).filter((r, i) => JSON.stringify(r) !== JSON.stringify(JSON.parse(orig)[i])).slice(0, 2)); const c = await g.changes(); ok(label + ': 未保存 0', c.rowCount === 0 && c.addedCount === 0 && c.removedCount === 0, c); };
  const chk = async (label) => { const bad = shapeOk(await g.rows()); ok(label + ': 形', bad.length === 0, bad[0]); };
  const v = async (id, f) => { const r = await g.row(id); const x = r[f]; return x && typeof x === 'object' && !Array.isArray(x) ? x.name : x; };
  // 関係者 4 列(owner,customer,rank,partner)を 2 行コピーして別の行へ
  await g.range('D-0001', 'owner', 'D-0002', 'partner'); await g.key('Control+c'); await g.wait(200); console.log(JSON.stringify(await g.readClip()));
  await g.focus('D-0005', 'owner'); await g.key('Control+v'); await g.wait(200); await chk('4列コピー');
  console.log(await v('D-0005', 'owner'), await v('D-0005', 'customer'), await v('D-0005', 'partner'), await v('D-0006', 'owner'), await v('D-0006', 'partner'));
  ok('owner/customer 写る', (await v('D-0005', 'owner')) === '田中' && (await v('D-0005', 'customer')) === '北海商事');
  ok('partner は元のまま', (await v('D-0005', 'partner')) === '第二代理店'); console.log('skipped', JSON.stringify((await g.events('pasteSkipped')).at(-1)).slice(0, 600));
  await undoAll('4列コピー');
  // 切り取り
  await g.range('D-0001', 'owner', 'D-0002', 'customer'); await g.key('Control+x'); await g.focus('D-0010', 'owner'); await g.key('Control+v'); await g.wait(200); await chk('切り取り');
  ok('切り取り 元が空', (await v('D-0001', 'owner')) === null && (await v('D-0002', 'customer')) === null && (await v('D-0010', 'owner')) === '田中' && (await v('D-0011', 'customer')) === '西国運輸', [await g.row('D-0001'), await g.row('D-0010')]);
  await undoAll('切り取り');
  // partner を含む切り取り
  await g.range('D-0001', 'customer', 'D-0002', 'partner'); await g.key('Control+x'); await g.focus('D-0005', 'customer'); await g.key('Control+v'); await g.wait(200); await chk('切り取り partner'); ok('partner 残る', (await v('D-0001', 'partner')) === '第一代理店' && (await v('D-0001', 'customer')) === '北海商事', [await g.row('D-0001'), await g.row('D-0005')]);
  await undoAll('切り取り partner');
  // Ctrl+D 3 列
  await g.range('D-0001', 'owner', 'D-0004', 'tags'); await g.key('Control+d'); await chk('Ctrl+D');
  ok('Ctrl+D 値', (await v('D-0004', 'owner')) === '田中' && (await v('D-0004', 'customer')) === '北海商事' && (await v('D-0004', 'partner')) === '第一代理店', await g.row('D-0004'));
  await undoAll('Ctrl+D');
  // Ctrl+R owner→customer→rank→partner
  await g.range('D-0001', 'owner', 'D-0004', 'partner'); await g.key('Control+r'); await g.wait(150); await chk('Ctrl+R'); console.log(await v('D-0002', 'customer'), await v('D-0002', 'partner'));
  await undoAll('Ctrl+R');
  await g.range('D-0001', 'partner', 'D-0004', 'qty'); await g.key('Control+r'); await g.wait(150); await chk('Ctrl+R partner→tags→qty'); console.log((await g.row('D-0002')).tags, (await g.row('D-0002')).qty); await undoAll('Ctrl+R2');
  // Delete
  await g.range('D-0001', 'status', 'D-0003', 'done'); await g.key('Delete'); await g.wait(150); await chk('Delete'); console.log(JSON.stringify(await g.row('D-0002'))); await undoAll('Delete');
  // fill handle: 担当〜タグ
  await g.range('D-0001', 'owner', 'D-0002', 'tags'); const h = await page.locator('.ssg-fill-handle').boundingBox(); const tgt = await g.cell('D-0006', 'tags').boundingBox();
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await page.mouse.down(); await page.mouse.move(tgt.x + 40, tgt.y + 10, { steps: 10 }); await page.mouse.up(); await g.wait(200); await chk('フィル');
  console.log(['D-0003','D-0004','D-0005','D-0006'].length, await v('D-0003', 'owner'), await v('D-0004', 'owner'), await v('D-0005', 'partner'), await v('D-0006', 'partner')); await undoAll('フィル');
  // 打って上書き partner
  await g.focus('D-0001', 'partner'); await page.keyboard.type('XYZ'); await g.key('Enter'); await g.wait(150); await chk('partner 打つ'); await g.shot('b-partner'); console.log('active', await page.evaluate(() => document.activeElement.tagName + ' ' + document.activeElement.value)); await g.key('Escape'); await undoAll('partner 打つ');
  // customer reject
  await g.focus('D-0001', 'customer'); await page.keyboard.type('知らない会社'); await g.key('Enter'); await g.wait(200); await chk('customer reject'); console.log('editor', await page.evaluate(() => document.activeElement.tagName + ' ' + document.activeElement.value)); await g.key('Escape');
  await g.clip('青木\t知らない会社\t\t直販'); await g.focus('D-0001', 'owner'); await g.key('Control+v'); await g.wait(200); await chk('知らない貼り付け'); console.log(JSON.stringify((await g.events('pasteSkipped')).at(-1)).slice(0, 500)); await undoAll('知らない貼り付け');
  // 一括入力
  await g.range('D-0001', 'customer', 'D-0004', 'customer'); await page.keyboard.type('山手電機'); await g.key('Control+Enter'); await g.wait(200); ok('一括入力', (await v('D-0004', 'customer')) === '山手電機' && (await g.row('D-0004')).customer.rank === 'A'); await undoAll('一括');
  // 置換 customer
  await g.focus('D-0001', 'title'); await g.key('Control+h'); await g.wait(200); await page.keyboard.insertText('田中'); await g.wait(400); await page.locator('.my-find input').nth(1).click(); await page.keyboard.insertText('佐藤'); await page.locator('.my-find button', { hasText: 'すべて置換' }).click(); await g.wait(500); console.log(await page.locator('.my-replace-msg').allInnerTexts()); await chk('置換'); ok('田中が佐藤', (await g.rows()).every((r) => r.owner?.name !== '田中'));
  await page.locator('.my-find input').first().click(); await page.keyboard.press('Control+a'); await page.keyboard.insertText('商事'); await g.wait(400); await page.locator('.my-find input').nth(1).click(); await page.keyboard.press('Control+a'); await page.keyboard.insertText('商会'); await page.locator('.my-find button', { hasText: 'すべて置換' }).click(); await g.wait(500); console.log(await page.locator('.my-replace-msg').allInnerTexts()); await chk('置換2');
  await page.locator('.my-find input').first().click(); await page.keyboard.press('Control+a'); await page.keyboard.insertText('第一代理店'); await g.wait(400); await page.locator('.my-find input').nth(1).click(); await page.keyboard.press('Control+a'); await page.keyboard.insertText('直販'); await page.locator('.my-find button', { hasText: 'すべて置換' }).click(); await g.wait(500); console.log(await page.locator('.my-replace-msg').allInnerTexts()); await chk('置換3');
  await g.key('Escape'); await undoAll('置換');
  // 右クリック貼り付け / 内容を消す
  await g.range('D-0002', 'owner', 'D-0003', 'partner'); await g.cell('D-0002', 'owner').click({ button: 'right' }); await page.locator('[role=menuitem]', { hasText: '内容を消す' }).click(); await g.wait(200); await chk('内容を消す'); console.log(await v('D-0002', 'owner'), await v('D-0002', 'partner')); await undoAll('内容を消す');
  // 入力行
  await page.evaluate(() => window.__app.grid.current.focusNewRow()); await g.wait(300); await page.keyboard.type('手で足した案件'); await g.key('Tab'); console.log('active', await page.evaluate(() => window.__app.grid.current.getActiveCell()));
  await g.key('Tab'); await page.keyboard.type('伊藤'); await g.key('Tab'); await page.keyboard.type('高原食品'); await g.key('Tab'); await g.key('Tab'); await g.shot('b-newrow'); await g.key('Escape'); 
  await page.evaluate(() => window.__app.grid.current.commitNewRow()); await g.wait(200); const last = (await g.rows()).at(-1); ok('入力行', last.title === '手で足した案件' && last.owner?.name === '伊藤' && last.customer?.rank === 'B', last); await chk('入力行');
  await undoAll('入力行');
  // 入力行へ複数貼り付け
  await g.clip('貼った 1\t受注\t田中\t山手電機\nひどい\t謎\t誰\t無い会社\n貼った 3\t失注\t渡辺\t'); await page.evaluate(() => window.__app.grid.current.focusNewRow()); await g.wait(200); await g.key('Control+v'); await g.wait(300); console.log(JSON.stringify((await g.rows()).slice(120).map((r) => [r.id, r.title, r.status, r.owner?.name, r.customer?.name])), JSON.stringify((await g.changes()).addedCount)); await chk('入力行の貼り付け');
  await undoAll('入力行の貼り付け');
  // AI set_cells
  console.log(JSON.stringify(await page.evaluate(() => { document.querySelectorAll('input[type=checkbox]'); })));
  await page.locator('label', { hasText: '確認' }).first().click(); await g.wait(100);
  const w = await g.tool('set_cells', { edits: [ { rowKey: 'D-0001', column: 'owner', value: '青木' }, { rowKey: 'D-0002', column: 'owner', value: '無い人' }, { rowKey: 'D-0003', column: 'customer', value: '山手電機' }, { rowKey: 'D-0004', column: 'customer', value: '無い会社' }, { rowKey: 'D-0005', column: 'partner', value: '直販' }, { rowKey: 'D-0006', column: 'tags', value: ['急ぎ', '輸出'] }, { rowKey: 'D-0007', column: 'visitAt', value: '2027-03-04 09:15' }, { rowKey: 'D-0008', column: 'done', value: true }, { rowKey: 'D-0009', column: 'status', value: '受注' }, { rowKey: 'D-0010', column: 'score', value: 140 }, { rowKey: 'D-0011', column: 'owner', value: null }, { rowKey: 'D-0012', column: 'customer', value: '' }, { rowKey: 'D-0013', column: 'amount', value: 3 }, { rowKey: 'zzz', column: 'title', value: 'x' }] });
  console.log(JSON.stringify(w)); await chk('AI set_cells'); console.log(JSON.stringify([await v('D-0001', 'owner'), await v('D-0002', 'owner'), await v('D-0003', 'customer'), (await g.row('D-0006')).tags, (await g.row('D-0007')).visitAt, (await g.row('D-0008')).done, (await g.row('D-0009')).status, await v('D-0011', 'owner'), await v('D-0012', 'customer')]));
  await page.evaluate(() => window.__app.grid.current.focus()); await undoAll('AI');
  await done(g);
})().catch((e) => { console.log(e); process.exit(1); });
