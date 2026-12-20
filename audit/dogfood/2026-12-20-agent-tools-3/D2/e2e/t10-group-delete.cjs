// 行のグループの表で消す(開いたグループ・閉じたグループ)・元に戻す
const { open, show } = require('./lib.cjs')
;(async () => {
  const t = await open('?group=1', { policy: 'yes' })
  const { run, grid, page } = t
  // 原価が空の行(3 の倍数)を分類ごとに
  const info = await grid((g, a, app) => app.rows().filter((x) => x.cost === null).map((x) => [x.id, x.category]))
  const motor = info.filter((x) => x[1] === 'モーター').map((x) => x[0])
  const sensor = info.filter((x) => x[1] === 'センサー').map((x) => x[0])
  show('motor null-cost', motor.slice(0, 4))
  show('sensor null-cost', sensor.slice(0, 4))
  // センサーのグループを閉じる
  show('close sensor', await run('parts_open_rows', { target: 'groups', open: false, keys: ['センサー'], column: null }))
  show('handle deleteRows closed (dryRun)', await grid((g, ks) => { const r = g.deleteRows(ks, { dryRun: true }); return { ...r, rows: r.rows.map((x) => x.id) } }, sensor.slice(0, 2)))
  show('tool delete closed', await run('parts_delete_rows', { rowKeys: sensor.slice(0, 2) }))
  show('tool delete open motor', await run('parts_delete_rows', { rowKeys: motor.slice(0, 2) }))
  await t.frames()
  show('active', await grid((g) => { const c = g.getActiveCell(); return c && { key: g.getRowKey(c.row), row: c.row, col: c.col } }))
  show('screen', (await t.screenRows()).slice(0, 6).map((x) => `${x.key} ${x.name}`))
  show('view groups', (await run('parts_get_view', {})).view.rowGroups.groups.slice(0, 2))
  show('changes', await grid((g) => { const c = g.getChanges(); return { removed: c.removed?.map((x) => x.rowKey) } }))
  // 本物の Ctrl+Z
  await page.locator('.ssg-body-row[data-row-key^="P-"] [data-ssg-col-key="name"]').first().click()
  await page.keyboard.press('Control+z')
  await t.frames()
  show('after undo', { count: await grid((g, a, app) => app.rowCount()), removed: await grid((g) => g.getChanges().removedCount) })
  // 右クリックの「行を削除」で同じ行
  await page.locator(`.ssg-body-row[data-row-key="${motor[0]}"] [data-ssg-col-key="name"]`).first().click({ button: 'right' })
  await page.waitForTimeout(300)
  show('menu', await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"]')].map((x) => x.textContent)))
  show('target bbox / screen', { bbox: await page.locator(`.ssg-body-row[data-row-key="${motor[0]}"] [data-ssg-col-key="name"]`).first().boundingBox(), screen: (await t.screenRows()).slice(0, 8).map((x) => `${x.key} ${x.top}`) })
  await page.screenshot({ path: '/tmp/d2-t10.png' })
  if (!(await page.locator('[role="menuitem"]', { hasText: '行を削除' }).count())) { await t.browser.close(); return }
  await page.locator('[role="menuitem"]', { hasText: '行を削除' }).first().click()
  await t.frames()
  show('after menu delete', { count: await grid((g, a, app) => app.rowCount()), active: await grid((g) => { const c = g.getActiveCell(); return c && { key: g.getRowKey(c.row), row: c.row, col: c.col } }) })
  show('warnings', t.warnings())
  await t.browser.close()
})()