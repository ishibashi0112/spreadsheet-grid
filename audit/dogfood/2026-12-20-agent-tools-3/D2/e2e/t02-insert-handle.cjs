// ハンドルの insertRows: 位置・値・dryRun・理由・元に戻す・画面の印
const { open, show } = require('./lib.cjs')
const q = process.argv[2] ?? ''
;(async () => {
  const t = await open(q)
  const { page, grid } = t
  const state = () => grid((g, a, app) => ({ count: app.rowCount(), created: app.createdCount(), active: g.getActiveCell(), changes: g.getChanges() && { added: g.getChanges().addedCount, removed: g.getChanges().removedCount, rowCount: g.getChanges().rowCount } }))
  show('start', await state())

  // 1. 引数なし = 最後に 1 行
  let r = await grid((g) => g.insertRows())
  await t.frames()
  show('1 insertRows() result', r)
  show('1 state', await state())
  show('1 screen (last rows)', (await t.screenRows()).slice(-3))
  show('1 activeCell key', await grid((g) => { const c = g.getActiveCell(); return c && { key: g.getRowKey(c.row), col: c.col } }))

  // 2. after + 値(全角の数・候補に無い値・書けない列なし・見せない列)
  r = await grid((g) => g.insertRows({ after: 'P-0010', values: [{ name: '追加A', qty: '１２', unitPrice: '1,200', category: 'モーター' }, { name: '追加B', category: '存在しない', qty: -5, supplier: '東洋部品', cost: 999 }, { nope: 1, qty: 'abc' }] }))
  await t.frames()
  show('2 after P-0010 result', r)
  show('2 rows around', await grid((g, a, app) => { const rs = app.rows(); const i = rs.findIndex((x) => x.id === 'P-0010'); return rs.slice(i, i + 5) }))
  show('2 screen', (await t.screenRows()).slice(0, 16).map((x) => `${x.key} ${x.name} ${x.added ? '+' : ''}`))
  show('2 active', await grid((g) => { const c = g.getActiveCell(); return c && { key: g.getRowKey(c.row), col: c.col, row: c.row } }))

  // 3. before 先頭に 3 行
  r = await grid((g) => g.insertRows({ before: 'P-0001', count: 3 }))
  await t.frames()
  show('3 before P-0001 count 3', r)
  show('3 first rows', await grid((g, a, app) => app.rows().slice(0, 5).map((x) => x.id)))

  // 4. dryRun: createRow を呼ぶか
  const before = await grid((g, a, app) => app.createdCount())
  r = await grid((g) => g.insertRows({ values: [{ name: 'ドライ' }, { name: 'ドライ2' }], dryRun: true }))
  show('4 dryRun', { r, createdBefore: before, createdAfter: await grid((g, a, app) => app.createdCount()), count: await grid((g, a, app) => app.rowCount()) })

  // 5. 理由
  show('5 notShown', await grid((g) => g.insertRows({ after: 'NOPE' })))
  show('5 tooMany', await grid((g) => g.insertRows({ count: 1001 })))
  show('5 count 0', await grid((g) => g.insertRows({ count: 0 })))
  show('5 count -1', await grid((g) => g.insertRows({ count: -1 })))
  show('5 count 1.5', await grid((g) => g.insertRows({ count: 1.5 })))
  show('5 values []', await grid((g) => g.insertRows({ values: [] })))
  show('5 both before & after', await grid((g) => g.insertRows({ before: 'P-0020', after: 'P-0030', dryRun: true })))
  show('5 number key "P-0020"', await grid((g) => g.insertRows({ before: 'P-0020', dryRun: true })))

  // 6. 元に戻す(本物の Ctrl+Z)
  const countBefore = await grid((g, a, app) => app.rowCount())
  await page.locator('.ssg-body-row[data-row-key] [data-ssg-col-key="name"]').first().click()
  await page.keyboard.press('Control+z')
  await t.frames()
  show('6 after 1 undo', { countBefore, count: await grid((g, a, app) => app.rowCount()), first: await grid((g, a, app) => app.rows().slice(0, 3).map((x) => x.id)) })
  await page.keyboard.press('Control+z')
  await t.frames()
  show('6 after 2 undo', { count: await grid((g, a, app) => app.rowCount()) })
  await page.keyboard.press('Control+z')
  await t.frames()
  show('6 after 3 undo', { count: await grid((g, a, app) => app.rowCount()), changes: (await state()).changes })

  show('log rowsChange', (await t.appLog()).filter((e) => e.type === 'rowsChange'))
  show('warnings', t.warnings())
  await t.browser.close()
})()