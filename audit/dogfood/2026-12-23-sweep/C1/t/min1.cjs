const { open } = require('./lib.cjs');
(async () => { const g = await open(process.env.OLD ? { base: process.env.OLD } : {}); const { page } = g;
 const sum = async (l) => { const c = await g.changes(); const r = (await g.rows()).find((r) => r.id === 'D-0002'); console.log(l.padEnd(28), 'title=', r?.title ?? '(行なし)', '| rows', JSON.stringify(c.rows.map((r) => [r.rowKey, r.columnKeys, r.original.title])), 'added', c.added?.length, 'removed', c.removed?.length, '| 印', await page.locator('.ssg-body-cell--unsaved').count(), await page.locator('button', { hasText: /^保存/ }).innerText()); };
 await sum('はじめ'); await g.focus('D-0002', 'title'); await page.keyboard.type('x'); await page.keyboard.press('Control+a'); await page.keyboard.type('EDITED'); await g.key('Enter'); await sum('1 セルを直す');
 await g.cell('D-0002', 'title').click({ button: 'right' }); await page.locator('[role=menuitem]', { hasText: '行を削除' }).click(); await g.wait(150); await sum('2 その行を消す');
 await page.evaluate(() => window.__app.grid.current.revertChanges()); await g.wait(150); await sum('3 revertChanges()');
 await page.evaluate(() => window.__app.grid.current.focus()); await g.key('Control+z'); await g.wait(100); await sum('4 Ctrl+Z(取り消しを戻す)'); await g.key('Control+z'); await g.wait(100); await sum('5 Ctrl+Z(削除を戻す)'); await g.shot('min1'); await g.key('Control+z'); await g.wait(100); await sum('6 Ctrl+Z(編集を戻す)');
 console.log(g.logs); await g.browser.close(); })();
