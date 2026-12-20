// 続けて呼ぶ(描き直す前に): insertRows → insertRows(after 前に足した行) → deleteRows(前に足した行) → setCellNotes
const { open, show } = require('./lib.cjs')
const q = process.argv[2] ?? ''
;(async () => {
  const t = await open(q)
  const { grid } = t
  const r = await grid((g) => {
    const a = g.insertRows({ after: 'P-0005', values: [{ name: '連続1' }] })
    const b = g.insertRows({ after: a.rowKeys[0], values: [{ name: '連続2' }] })
    const c = g.insertRows({ before: b.rowKeys[0], values: [{ name: '連続3' }] })
    const d = g.deleteRows(['P-0006', a.rowKeys[0]])
    const e = g.setCellNotes([{ rowKey: b.rowKeys[0], columnKey: 'name', text: '足したばかりの行へ' }])
    const f = g.deleteRows([c.rowKeys[0]], { dryRun: true })
    const h = g.insertRows({ after: 'P-0006' }) // 消したばかりの行の後ろ
    return { a, b, c, d: { ...d, rows: d.rows.map((x) => x.id) }, e, f: { ...f, rows: f.rows.map((x) => x.id) }, h }
  })
  show('results', r)
  await t.frames(4)
  show('rows 3..9', await grid((g, a, app) => app.rows().slice(3, 9).map((x) => `${x.id} ${x.name}`)))
  show('notes', await grid((g, a, app) => app.notes()))
  show('getCellNotes', await grid((g) => g.getCellNotes()))
  show('changes', await grid((g) => { const c = g.getChanges(); return { added: c.added?.map((x) => x.rowKey), removed: c.removed?.map((x) => x.rowKey) } }))
  show('log', (await t.appLog()).filter((e) => e.type === 'rowsChange' || e.type === 'notesChange'))
  show('screen', (await t.screenRows()).slice(0, 10).map((x) => `${x.key} ${x.name} ${x.added ? '+' : ''} ${x.notes ?? ''}`))
  // 元に戻すを順に
  await t.page.locator('.ssg-body-row[data-row-key="P-0001"] [data-ssg-col-key="name"]').first().click()
  for (let i = 0; i < 4; i += 1) {
    await t.page.keyboard.press('Control+z')
    await t.frames()
    show(`undo ${i + 1}`, await grid((g, a, app) => ({ count: app.rowCount(), r: app.rows().slice(3, 9).map((x) => `${x.id} ${x.name}`) })))
  }
  show('warnings', t.warnings())
  await t.browser.close()
})()