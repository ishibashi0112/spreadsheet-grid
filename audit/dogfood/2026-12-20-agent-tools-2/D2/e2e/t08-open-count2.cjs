const { open, show } = require('./lib.cjs')
;(async () => {
  const t = await open()
  const st = async (label) => {
    const s = await t.grid((g) => g.getState().closedTreeRows)
    const v = (await t.run('bom_get_view', {})).view.treeRows
    console.log(label, 'state', s.length, 'view', v.closed, s.includes('P1') ? 'P1 closed' : '')
  }
  const step = async (label, input) => { const r = await t.run('bom_open_rows', input); console.log(label, JSON.stringify(r)); await st('  ->') }
  await st('initial')
  await step('open P1-2', { target: 'treeRows', open: true, keys: ['P1-2'], column: null })
  await step('open P2-3-4', { target: 'treeRows', open: true, keys: ['P2-3-4'], column: null })
  await step('close P1', { target: 'treeRows', open: false, keys: ['P1'], column: null })
  await step('open all', { target: 'treeRows', open: true, keys: null, column: null })
  await t.browser.close()
})()