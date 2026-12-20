// AI の道具 add_rows: confirm の中身・値の規則・見せない列・上限・位置・dryRun の createRow
const { open, show } = require('./lib.cjs')
const q = process.argv[2] ?? ''
;(async () => {
  const t = await open(q, { policy: 'yes' })
  const { run, grid } = t
  const def = await t.page.evaluate(() => window.agentTools.definitions.find((d) => d.name === 'parts_add_rows'))
  show('definition', def)

  // 1. 末尾に 2 行(全角の数・候補に無い値・見せない列・無い列・3 桁区切り)
  let created0 = await grid((g, a, app) => app.createdCount())
  let r = await run('parts_add_rows', {
    rows: [
      { cells: [{ column: 'name', value: 'AI 追加 1' }, { column: 'qty', value: '１２０' }, { column: 'category', value: 'センサー' }, { column: 'unitPrice', value: '3,400' }] },
      { cells: [{ column: 'name', value: 'AI 追加 2' }, { column: 'category', value: 'タイヤ' }, { column: 'cost', value: 123 }, { column: 'nope', value: 1 }, { column: 'qty', value: -3 }, { column: 'supplier', value: '東洋部品' }] },
    ],
    before: null,
    after: null,
  })
  show('1 result', r)
  show('1 created delta (2 rows; confirm on → dryRun + real = 4?)', (await grid((g, a, app) => app.createdCount())) - created0)
  show('1 confirm request', (await t.appLog()).filter((e) => e.type === 'confirm:open').map((e) => e.value))
  show('1 last rows', await grid((g, a, app) => app.rows().slice(-2)))
  show('1 active', await grid((g) => { const c = g.getActiveCell(); return c && { key: g.getRowKey(c.row), col: c.col } }))
  show('1 screen tail', (await t.screenRows()).slice(-3).map((x) => `${x.key} ${x.name} ${x.added ? '+' : ''}`))
  await t.clearLog()

  // 2. after でキーを指定、数のキーを文字で
  r = await run('parts_add_rows', { rows: [{ cells: [{ column: 'name', value: '真ん中' }] }], before: null, after: 'P-0020' })
  show('2 after P-0020', r)
  show('2 position', await grid((g, a, app) => { const rs = app.rows(); const i = rs.findIndex((x) => x.id === 'P-0020'); return rs.slice(i, i + 3).map((x) => x.id + ' ' + x.name) }))

  // 3. 無いキー・両方
  show('3 notShown', await run('parts_add_rows', { rows: [{ cells: [] }], before: 'NOPE', after: null }))
  show('3 both', await run('parts_add_rows', { rows: [{ cells: [] }], before: 'P-0030', after: 'P-0031' }))
  show('3 empty rows', await run('parts_add_rows', { rows: [], before: null, after: null }))
  show('3 bad input', await run('parts_add_rows', { rows: 'x' }))
  show('3 missing before/after', await run('parts_add_rows', { rows: [{ cells: [{ column: 'name', value: '欄なし' }] }] }))

  // 4. 上限(既定 100)
  const many = Array.from({ length: 101 }, (_, i) => ({ cells: [{ column: 'name', value: `多 ${i}` }] }))
  show('4 101 rows', await run('parts_add_rows', { rows: many, before: null, after: null }))

  // 5. confirm で断る
  await t.page.evaluate(() => { window.__app.confirmPolicy.value = 'no' })
  created0 = await grid((g, a, app) => app.createdCount())
  const count0 = await grid((g, a, app) => app.rowCount())
  show('5 declined', await run('parts_add_rows', { rows: [{ cells: [{ column: 'name', value: '断られる' }] }], before: null, after: null }))
  show('5 created delta / count', { created: (await grid((g, a, app) => app.createdCount())) - created0, count: (await grid((g, a, app) => app.rowCount())) - count0 })

  // 6. 同じ列を 2 回書いた行
  await t.page.evaluate(() => { window.__app.confirmPolicy.value = 'yes' })
  show('6 dup column', await run('parts_add_rows', { rows: [{ cells: [{ column: 'name', value: 'a' }, { column: 'name', value: 'b' }] }], before: null, after: null }))
  // 7. 値の形(数・null・配列・オブジェクト)
  show('7 value types', await run('parts_add_rows', { rows: [{ cells: [{ column: 'name', value: 123 }, { column: 'qty', value: null }, { column: 'location', value: ['A', 'B'] }, { column: 'unitPrice', value: { x: 1 } }] }], before: null, after: null }))
  show('7 last row', await grid((g, a, app) => app.rows().slice(-1)))
  show('get_view editableColumns', (await run('parts_get_view', {})).editableColumns)

  show('warnings', t.warnings())
  await t.browser.close()
})()