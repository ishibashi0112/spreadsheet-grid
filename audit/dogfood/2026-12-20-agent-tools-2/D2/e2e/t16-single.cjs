const { open, show } = require('./lib.cjs')
;(async () => {
  const t = await open('?single=1')
  const sel = () => t.grid((g) => ({ model: g.getRowSelection(), count: g.getSelectedRowCount() }))
  for (const [label, input] of [
    ['set P1-1', { action: 'set', keys: ['P1-1'] }],
    ['set 2 keys', { action: 'set', keys: ['P1-2', 'P1-3'] }],
    ['add P4-2-2-2 (closed) = replace', { action: 'add', keys: ['P4-2-2-2'] }],
    ['add 2 keys', { action: 'add', keys: ['P1-2', 'P1-3'] }],
    ['all', { action: 'all', keys: null }],
    ['remove other key', { action: 'remove', keys: ['P1-1'] }],
    ['remove current', { action: 'remove', keys: ['P4-2-2-2'] }],
    ['set same key twice', { action: 'set', keys: ['P1-1', 'P1-1'] }],
    ['none', { action: 'none', keys: null }],
  ]) {
    const r = await t.run('bom_select_rows', input)
    const gv = await t.run('bom_get_view', {})
    show(label, { r, handle: await sel(), view: gv.view.rowSelection, features: gv.features.rowSelection })
  }
  await t.browser.close()
})()