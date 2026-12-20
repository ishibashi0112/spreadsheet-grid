const { open, show } = require('./lib.cjs')
;(async () => {
  const t = await open()
  await t.run('bom_open_rows', { target: 'treeRows', open: true, keys: null, column: null })
  await t.run('bom_select_rows', { action: 'all', keys: null })
  await t.run('bom_read_rows', { start: 0, count: 50, columns: null })
  show('console (non-debug)', t.consoleMessages.filter((m) => m.type !== 'debug'))
  await t.browser.close()
})()