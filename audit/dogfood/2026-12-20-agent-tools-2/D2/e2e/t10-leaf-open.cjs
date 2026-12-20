const { open, show } = require('./lib.cjs')
;(async () => {
  const t = await open()
  await t.clearLog()
  const before = (await t.run('bom_get_view', {})).view.treeRows
  const r = await t.run('bom_open_rows', { target: 'treeRows', open: true, keys: ['P1-1-1-1'], column: null })
  const after = (await t.run('bom_get_view', {})).view.treeRows
  await t.page.waitForTimeout(500)
  show('leaf open', { r, before, after, treeOpen: (await t.appLog()).filter((l) => l.type === 'treeOpen'), screen: (await t.screenRows()).slice(0, 10).map((s) => `${s.key}:${s.expanded}`) })
  // 閉じた親の下の、子を持つ行を「閉じる」
  await t.clearLog()
  const r2 = await t.run('bom_open_rows', { target: 'treeRows', open: false, keys: ['P2-1-1'], column: null })
  await t.page.waitForTimeout(300)
  show('close closed-subtree row P2-1-1 (already closed, parent P2-1 closed)', { r2, treeOpen: (await t.appLog()).filter((l) => l.type === 'treeOpen'), closed: (await t.run('bom_get_view', {})).view.treeRows })
  await t.page.screenshot({ path: '/tmp/dogfood/shots/d2-leaf.png' })
  await t.browser.close()
})()