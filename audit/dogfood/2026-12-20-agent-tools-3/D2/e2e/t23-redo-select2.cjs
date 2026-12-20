// やり直すの後に選ぶセル: 変更の後に別のセルへ動いてから元に戻す / やり直す(UR-1)。画面の編集・insertRows・deleteRows・add_rows
const { open, show } = require('./lib.cjs')
;(async () => {
  const t = await open('', { policy: 'yes' })
  const { grid, page, run } = t
  const active = () => grid((g) => { const c = g.getActiveCell(); return c && `${g.getRowKey(c.row)}#${c.col}` })
  const cell = (k, c) => page.locator(`.ssg-body-row[data-row-key="${k}"] [data-ssg-col-key="${c}"]`).first()
  const cycle = async (label, change) => {
    await cell('P-0002', 'qty').click()
    await change()
    await t.frames()
    const after = await active()
    await cell('P-0003', 'name').click()
    await page.keyboard.press('Control+z'); await t.frames()
    const undo = await active()
    await cell('P-0006', 'location').click()
    await page.keyboard.press('Control+y'); await t.frames()
    const redo = await active()
    show(label, { after, undo, redo })
  }
  await cycle('screen edit P-0008 qty', async () => { await cell('P-0008', 'qty').click(); await page.keyboard.type('7'); await page.keyboard.press('Enter') })
  await cycle('setCellValues P-0009 qty', () => grid((g) => g.setCellValues([{ rowKey: 'P-0009', columnKey: 'qty', value: 9 }])))
  await cycle('insertRows after P-0004', () => grid((g) => g.insertRows({ after: 'P-0004', count: 1 })))
  await cycle('deleteRows P-0010', () => grid((g) => g.deleteRows(['P-0010'])))
  await cycle('add_rows tool after P-0011', () => run('parts_add_rows', { rows: [{ cells: [{ column: 'name', value: 'AI 行' }] }], before: null, after: 'P-0011' }))
  show('warnings', t.warnings())
  await t.browser.close()
})()