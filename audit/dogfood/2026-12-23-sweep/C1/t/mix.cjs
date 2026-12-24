const { open, ok, done } = require('./lib.cjs');
(async () => {
  const g = await open(); const { page } = g; const start = JSON.stringify(await g.rows()); const same = async () => JSON.stringify(await g.rows()) === start;
  const undo = async (n) => { await page.evaluate(() => window.__app.grid.current.focus()); await g.key('Control+z', n); };
  // --- エクスポート・コピー
  const csv = await page.evaluate(() => { const h = window.__app.grid.current; return h.exportCsv({ scope: 'view', includeTotalRow: true }); }); const L = csv.split(/\r?\n/); console.log('CSV', L[0], '|', L[1], '|', L.at(-1) || L.at(-2), L.length);
  await g.range('D-0001', 'title', 'D-0002', 'done'); await g.key('Control+c'); await g.wait(400);
  const html = await page.evaluate(async () => { const [i] = await navigator.clipboard.read(); return i.types.includes('text/html') ? (await (await i.getType('text/html')).text()) : '(html なし)'; }); console.log('HTML', html.replace(/style="[^"]*"/g, '').slice(0, 900)); console.log('TSV', JSON.stringify(await g.readClip()));
  // --- 確認の画面(人が答える)
  const askBtn = (n) => page.locator('button', { hasText: n }); 
  await askBtn('先頭の 2 行を消す').click(); await page.waitForSelector('dialog[open]'); await g.shot('confirm'); console.log('確認の文', (await page.locator('dialog').innerText()).replace(/\n/g, ' / ').slice(0, 300)); await page.locator('dialog button', { hasText: 'やめる' }).click(); await g.wait(200); ok('やめると変わらない', await same()); console.log('  答え', JSON.stringify((await g.events('agent')).at(-1)).slice(0, 200));
  await askBtn('先頭の 2 行を消す').click(); await page.waitForSelector('dialog[open]'); await page.locator('dialog button').last().click(); await g.wait(250); ok('2 行消えた', (await g.rows()).length === 118);
  await askBtn('行を 2 つ足す').click(); await page.waitForSelector('dialog[open]'); console.log('足す確認', (await page.locator('dialog').innerText()).replace(/\n/g, ' / ').slice(0, 400)); await g.shot('confirm-add'); await page.locator('dialog button').last().click(); await g.wait(250); const add = (await g.rows()).slice(-2); console.log(' ', JSON.stringify(add)); ok('足した 2 行の形', add[0].owner?.team && add[0].customer?.rank && add[0].tags.join() === 'urgent,new' && add[1].owner?.id === 'p2' && add[1].due === '2027-02-03', add);
  await askBtn('メモを付ける').click(); await page.waitForSelector('dialog[open]'); await page.locator('dialog button').last().click(); await g.wait(200); const notes = await page.evaluate(() => window.__app.notes); console.log('メモ', JSON.stringify(notes));
  await askBtn('承認する').click(); await page.waitForSelector('dialog[open]'); console.log('承認の確認', (await page.locator('dialog').innerText()).replace(/\n/g, ' / ')); await page.keyboard.press('Escape'); await g.wait(200); console.log('  Esc の答え', JSON.stringify((await g.events('agent')).at(-1)).slice(0, 220));
  await askBtn('承認する').click(); await page.waitForSelector('dialog[open]'); await page.locator('dialog button').last().click(); await g.wait(200); ok('承認 1 行', (await g.rows()).filter((r) => r.approved).length >= 1); console.log('  未保存', JSON.stringify((await g.changes()).rows.map((r) => [r.rowKey, r.columnKeys])));
  // --- 保存の 300ms の間の編集
  await g.focus('D-0005', 'title'); await page.keyboard.type('a'); await page.keyboard.press('Control+a'); await page.keyboard.type('before'); await page.keyboard.press('Enter'); await askBtn(/^保存/).click(); await g.focus('D-0005', 'title'); await page.keyboard.type('a'); await page.keyboard.press('Control+a'); await page.keyboard.type('during'); await page.keyboard.press('Enter'); await page.evaluate(() => window.__app.agentTools.execute('deals_set_cells', { edits: [] })); await g.wait(600);
  let c = await g.changes(); ok('保存の間の編集は未保存に残る', c.rows.length === 1 && c.rows[0].rowKey === 'D-0005' && c.rows[0].original.title === 'before' && !c.added.length && !c.removed.length, c);
  await undo(8); c = await g.changes(); console.log('全部戻した後', c.rowCount, c.addedCount, c.removedCount, '行', (await g.rows()).length); ok('rows は最初', await same()); console.log('  保存前と比べた未保存', JSON.stringify({ r: c.rows.map((r) => [r.rowKey, r.columnKeys.join()]), a: c.added.map((r) => r.rowKey), d: c.removed.map((r) => r.rowKey) }));
  // --- 列グループを閉じて貼る・AI が隠れた列へ書く
  await page.evaluate(() => window.__app.grid.current.setColumnGroupOpen('who', false)); await g.wait(200); await g.clip('田中\t北海商事\tA\t第一'); await g.focus('D-0010', 'customer'); await g.clip('北海商事\t急ぎ\t5'); await g.key('Control+v'); await g.wait(250); const r10 = (await g.row('D-0010')); console.log('閉じたグループの上に貼る', JSON.stringify(r10)); ok('見えている列だけに入る', r10.customer?.name === '北海商事' && r10.tags.join() === 'urgent' && r10.qty === 5 && r10.partner !== '急ぎ', r10);
  const hid = await g.tool('set_cells', { edits: [{ rowKey: 'D-0011', column: 'owner', value: '佐藤' }] }).catch((e) => e.message); console.log('隠れた列へ AI', page.locator('dialog') && JSON.stringify(hid).slice(0, 300));
  await done(g);
})().catch((e) => { console.log(e); process.exit(1); });
