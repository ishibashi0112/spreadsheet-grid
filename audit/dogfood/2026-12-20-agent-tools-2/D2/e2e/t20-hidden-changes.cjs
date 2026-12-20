// 見せない列の変更・足した行・消した行と read_changes / revert_changes
const { open, show } = require('./lib.cjs')
const settle = (t) => t.page.waitForTimeout(400)
;(async () => {
  const t = await open('?noconfirm=1')
  await t.run('bom_open_rows', { target: 'treeRows', open: true, keys: null, column: null })
  const changes = () => t.grid((g) => { const c = g.getChanges(); return { rows: c.rows.map((r) => `${r.rowKey}:${r.columnKeys.join('+')}`), added: (c.added ?? []).map((r) => r.rowKey), removed: (c.removed ?? []).map((r) => r.rowKey) } })
  // 人の変更: 見せない列だけ / 見せない列と見える列 / 見える列だけ
  await t.grid((g) => g.setCellValues([
    { rowKey: 'P1-2-1-1', columnKey: 'secret', value: 1234567 },
    { rowKey: 'P1-2-1-2', columnKey: 'secret', value: 2345678 },
    { rowKey: 'P1-2-1-2', columnKey: 'qty', value: 50 },
    { rowKey: 'P1-2-1-3', columnKey: 'qty', value: 60 },
  ]))
  await settle(t)
  // 人が行を足す(見せない列なし・あり)と消す
  await t.page.evaluate(() => window.__app.addChild('P2-2-2'))
  await settle(t)
  await t.page.evaluate(() => window.__app.addChild('P2-2-3'))
  await settle(t)
  const addedKeys = (await changes()).added
  await t.grid((g, k) => g.setCellValues([{ rowKey: k, columnKey: 'secret', value: 3456789 }]), addedKeys[1])
  await settle(t)
  await t.page.evaluate(() => window.__app.deleteChecked(['P3-1-1']))
  await settle(t)
  show('handle changes', await changes())
  show('get_view unsavedChanges', (await t.run('bom_get_view', {})).view.unsavedChanges)
  const rc = await t.run('bom_read_changes', { start: 0, count: 50 })
  show('read_changes', rc)
  show('secret leak in read_changes?', /1234567|2345678|3456789|7\d{6}/.test(JSON.stringify(rc)))
  const rc2 = await t.run('bom_read_changes', { start: 1, count: 1 })
  show('read_changes start 1 count 1', rc2)
  // 戻す: 見せない列のある行・見える列だけの行・足した行(見せない列なし / あり)・消した行
  const r1 = await t.run('bom_revert_changes', { rowKeys: ['P1-2-1-1', 'P1-2-1-2', 'P1-2-1-3', ...addedKeys, 'P3-1-1', 'P3-1-1-2', 'NOPE'] })
  show('revert selected', r1)
  await settle(t)
  show('handle changes after revert', await changes())
  show('screen has P3-1-1?', (await t.grid((g) => g.getViewRowIndex('P3-1-1'))))
  // 全部戻す
  const r2 = await t.run('bom_revert_changes', { rowKeys: null })
  show('revert all', r2)
  show('handle changes after revert all', await changes())
  // 元に戻す 1 回で revert が戻るか
  await t.page.click('#btn-undo')
  await settle(t)
  show('after undo (revert all undone?)', await changes())
  show('warnings', t.warnings().map((w) => w.text.slice(0, 200)))
  await t.browser.close()
})()