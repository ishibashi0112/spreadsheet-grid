// 始め方(F2 / 打ち始め / Enter)と、ほかの行・表の外を押したときの保存
const L = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await L.open()
  const editingRow = () => page.evaluate(() => document.querySelector('.ssg-body-row--row-editing')?.getAttribute('data-row-index') ?? null)
  const actCell = () => page.evaluate(() => { const a = document.querySelector('.ssg-body-cell[aria-selected="true"]'); return a && `${a.closest('.ssg-body-row').getAttribute('data-row-index')}:${a.getAttribute('data-ssg-col-key')}` })
  // F2
  let n0 = await L.logLen(page)
  await L.clickCell(page, 4, 'customer'); await page.keyboard.press('F2'); await page.waitForTimeout(150)
  console.log('F2: editing', await editingRow(), 'editor', JSON.stringify(await L.editorValue(page)), 'log', JSON.stringify(await L.getLog(page, n0)))
  await page.keyboard.press('End'); await page.keyboard.type('(本社)')
  // ほかの行を押す → 保存
  n0 = await L.logLen(page)
  await L.clickCell(page, 7, 'rep'); await page.waitForTimeout(300)
  console.log('click other row: editing', await editingRow(), 'active', await actCell(), 'log', JSON.stringify(await L.getLog(page, n0)))
  // 打ち始め
  n0 = await L.logLen(page)
  await page.keyboard.type('鈴', { delay: 30 }); await page.waitForTimeout(250)
  console.log('typing start: editing', await editingRow(), 'editor', JSON.stringify(await L.editorValue(page)), 'log', JSON.stringify(await L.getLog(page, n0)))
  await page.screenshot({ path: '../shots/t5-search-select.png' })
  await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  console.log('after Esc: editing', await editingRow(), 'log', JSON.stringify(await L.getLog(page, n0)))
  // Enter で始める
  n0 = await L.logLen(page)
  await L.clickCell(page, 7, 'customer'); await page.keyboard.press('Enter'); await page.waitForTimeout(200)
  console.log('Enter start: editing', await editingRow(), 'editor', JSON.stringify(await L.editorValue(page)), 'log', JSON.stringify(await L.getLog(page, n0)))
  await page.keyboard.press('Control+A'); await page.keyboard.type('青葉工業')
  // 表の外の Mantine のボタン(明細を開く)を押す → 保存
  n0 = await L.logLen(page)
  await page.click('[data-testid="open-dialog"]'); await page.waitForTimeout(500)
  console.log('click outside button: editing', await editingRow(), 'log', JSON.stringify(await L.getLog(page, n0)))
  console.log('rows id8', (await L.rowById(page, 8)).customer, 'modal open', await page.isVisible('.mantine-Modal-content'))
  await page.keyboard.press('Escape'); await page.waitForTimeout(400)
  // 表の外の TextInput を押す
  n0 = await L.logLen(page)
  await L.dblclickCell(page, 8, 'customer'); await page.keyboard.press('Control+A'); await page.keyboard.type('丸山物産')
  await page.click('[data-testid="memo-input"]'); await page.waitForTimeout(300)
  console.log('click outside input: editing', await editingRow(), 'focus', JSON.stringify(await L.active(page)), 'log', JSON.stringify(await L.getLog(page, n0)))
  // 行の中の別の欄を押す → その欄を開く
  n0 = await L.logLen(page)
  await L.dblclickCell(page, 9, 'customer'); await page.keyboard.press('Control+A'); await page.keyboard.type('三栄精密工業')
  await L.clickCell(page, 9, 'unitPrice'); await page.waitForTimeout(250)
  console.log('click same row other field: editing', await editingRow(), 'editor', JSON.stringify(await L.editorValue(page)), 'active', await actCell(), 'log', JSON.stringify(await L.getLog(page, n0)))
  // ↓ で行を出る → 保存?
  n0 = await L.logLen(page)
  await page.keyboard.press('Escape') // ? Esc here cancels everything
  await page.waitForTimeout(200)
  console.log('Esc from price editor: editing', await editingRow(), 'log', JSON.stringify(await L.getLog(page, n0)))
  console.log('console', JSON.stringify(consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text))))
  await browser.close()
})()
