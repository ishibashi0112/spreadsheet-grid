// set_cells / setCellValues に文字でない値(オブジェクト・配列)を渡す(add_rows の 7 と比べる)
const { open, show } = require('./lib.cjs')
;(async () => {
  const t = await open('', { policy: 'yes' })
  const { run, grid } = t
  show('set_cells object/array', await run('parts_set_cells', { edits: [
    { rowKey: 'P-0010', column: 'qty', value: { x: 1 } },
    { rowKey: 'P-0010', column: 'location', value: ['A', 'B'] },
  ] }))
  show('row P-0010', await grid((g, a, app) => { const r = app.rows().find((x) => x.id === 'P-0010'); return { qty: r.qty, location: r.location } }))
  show('handle setCellValues object', await grid((g) => g.setCellValues([{ rowKey: 'P-0011', columnKey: 'qty', value: { x: 1 } }], { dryRun: true })))
  show('warnings', t.warnings())
  await t.browser.close()
})()