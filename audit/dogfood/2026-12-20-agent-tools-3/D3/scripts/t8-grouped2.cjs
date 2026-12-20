// 行グルーピング: 閉じたグループの開き方、確認の間の変化、グループの全行の削除と Ctrl+Z。展開行: 消して Ctrl+Z
const { open } = require('./lib.cjs');
(async () => {
  const { browser, page, exec, h, show, clean } = await open('/grouped');
  const collapsed = () => h(() => window.grid.getGroupRows().filter((g) => g.collapsed).map((g) => g.label));
  await h(() => window.grid.collapseAllGroups());
  await page.waitForTimeout(200);
  show('collapsed before set_notes', await collapsed());
  show('set_notes row 2 (関西)', await exec('grouped_set_notes', { notes: [{ rowKey: 2, column: 'note', text: '閉じた中' }] }));
  show('collapsed after set_notes', await collapsed());
  await h(() => window.grid.collapseAllGroups());
  await page.waitForTimeout(200);
  await h(() => { window.confirmMode = 'no'; });
  show('delete declined', await exec('grouped_delete_rows', { rowKeys: [3] }));
  show('collapsed after declined delete', await collapsed());
  // 確認の間に人がグループを閉じる
  await h(() => { window.confirmMode = 'manual'; });
  const p = page.evaluate(() => window.agentTools.execute('grouped_delete_rows', { rowKeys: [4] }));
  await page.waitForSelector('[data-testid=confirm-panel]');
  await h(() => window.grid.collapseAllGroups());
  await page.waitForTimeout(100);
  await page.click('[data-testid=confirm-yes]');
  show('collapsed while asked', await p);
  await h(() => { window.confirmMode = 'yes'; window.grid.expandAllGroups(); });
  await page.waitForTimeout(200);
  // 1 つのグループの行をすべて消す
  const all = await exec('grouped_read_rows', { start: 0, count: 50, columns: ['id', 'region'] });
  const groups = {};
  for (const r of all.rows) (groups[r.group] ??= []).push(r.key);
  const [name, keys] = Object.entries(groups).sort((a, b) => a[1].length - b[1].length)[0];
  show('group to empty', { name, n: keys.length });
  const del = await exec('grouped_delete_rows', { rowKeys: keys });
  show('delete whole group', { ok: del.ok, deleted: del.deleted, error: del.error });
  show('groups now', await h(() => window.grid.getGroupRows().map((g) => `${g.label}:${g.leafCount}`)));
  show('active after delete', await h(() => window.grid.getActiveCell()));
  await page.locator('.ssg-body-cell').nth(2).click();
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  show('groups after Ctrl+Z', await h(() => window.grid.getGroupRows().map((g) => `${g.label}:${g.leafCount}`)));
  // 展開行の表: 開いた行を消して Ctrl+Z
  const ex = (n, i) => exec(n, i, 'detail');
  await ex('detail_open_rows', { target: 'detailRows', open: true, keys: [7], column: null });
  await page.waitForTimeout(200);
  show('detail 7 open', await page.$('[data-testid=detail-7]') !== null);
  show('delete 7', (await ex('detail_delete_rows', { rowKeys: [7] })).deleted);
  await page.waitForTimeout(200);
  // 展開行の表のセルを押して Ctrl+Z
  const detailGrid = page.locator('section').nth(1);
  await detailGrid.locator('.ssg-body-cell').nth(4).click();
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  show('detail 7 back?', { panel: await page.$('[data-testid=detail-7]') !== null, expanded: await h(() => window.tables.detail.grid.getExpandedDetailRowKeys()), row7: await h(() => window.tables.detail.grid.getViewRowIndex(7)) });
  show('console', clean().join('\n'));
  await browser.close();
})();