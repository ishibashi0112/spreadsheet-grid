const { open, show } = require('./lib.cjs')
const settle = (t) => t.page.waitForTimeout(450)
;(async () => {
  const t = await open()
  await t.clearLog()
  let r = await t.run('bom_go_to_row', { rowKey: 'P4-3-2-4', index: null, column: 'supplier' })
  await settle(t)
  const scr = await t.screenRows()
  show('go_to_row P4-3-2-4', { r, onScreen: scr.find((s) => s.key === 'P4-3-2-4'), active: await t.grid((g) => { const c = g.getActiveCell(); return c && { key: g.getRowKey(c.row), col: c.col } }), log: (await t.appLog()).filter((l) => l.type !== 'rowSelection') })
  show('get_view activeCell', (await t.run('bom_get_view', {})).activeCell)
  // 位置で: read_rows の位置 → go_to_row の index
  const rr = await t.run('bom_read_rows', { start: 300, count: 1, columns: ['name'] })
  await t.clearLog()
  r = await t.run('bom_go_to_row', { rowKey: null, index: 300, column: null })
  await settle(t)
  const act = await t.grid((g) => { const c = g.getActiveCell(); return c && g.getRowKey(c.row) })
  show('go_to_row index 300', { r, readRowsKey: rr.rows[0].key, activeKey: act, log: (await t.appLog()).map((l) => l.type + ':' + JSON.stringify(l.value)) })
  // 見せない列・無い列・両方・どちらも無い・範囲外・文字のキー
  for (const input of [
    { rowKey: 'P1-1', index: null, column: 'secret' },
    { rowKey: 'P1-1', index: null, column: 'nope' },
    { rowKey: 'P1-1', index: 3, column: null },
    { rowKey: null, index: null, column: null },
    { rowKey: null, index: 525, column: null },
    { rowKey: null, index: -1, column: null },
    { rowKey: 'NOPE', index: null, column: null },
    { rowKey: null, index: 2.5, column: null },
  ]) show('go_to_row ' + JSON.stringify(input), await t.run('bom_go_to_row', input))
  // 人が社外秘の列を選んでいるときの get_view / read_selection
  await t.page.click('.ssg-body-row[data-row-key="P1"] [data-ssg-col-key="secret"]')
  await t.page.keyboard.down('Shift')
  await t.page.click('.ssg-body-row[data-row-key="P1-2"] [data-ssg-col-key="secret"]')
  await t.page.keyboard.up('Shift')
  await settle(t)
  const gv = await t.run('bom_get_view', {})
  show('get_view with secret selected', { activeCell: gv.activeCell, selection: gv.selection })
  show('read_selection with secret selected', await t.run('bom_read_selection', {}))
  // 品名〜社外秘を選ぶ
  await t.page.click('.ssg-body-row[data-row-key="P1"] [data-ssg-col-key="leadTime"]')
  await t.page.keyboard.down('Shift')
  await t.page.click('.ssg-body-row[data-row-key="P1-2"] [data-ssg-col-key="secret"]')
  await t.page.keyboard.up('Shift')
  await settle(t)
  const rs = await t.run('bom_read_selection', {})
  show('read_selection leadTime..secret', rs)
  show('secret leak in selection?', /7\d{6}|140,?0|\d{3},\d{3},\d{3}/.test(JSON.stringify(rs)))
  // go_to_row が行の選択(チェック)を変えないか
  show('row selection after go_to_row', await t.grid((g) => g.getRowSelection()))
  await t.browser.close()
})()