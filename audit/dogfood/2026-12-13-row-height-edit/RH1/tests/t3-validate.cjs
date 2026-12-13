// 検査のエラー
const L = require('./lib.cjs')
const errInfo = (page) => page.evaluate(() => {
  const cells = [...document.querySelectorAll('.ssg-body-cell--row-edit-error')].map((c) => ({ key: c.getAttribute('data-ssg-col-key'), inv: c.getAttribute('aria-invalid'), desc: c.getAttribute('aria-description') || c.getAttribute('aria-describedby'), row: c.closest('.ssg-body-row')?.getAttribute('data-row-index') }))
  const s = document.querySelector('[data-ssg-row-edit-strip]')
  const msgs = s ? [...s.querySelectorAll('button')].map((b) => ({ text: b.textContent, attr: b.getAttribute('data-ssg-row-edit-button'), tab: b.tabIndex })) : null
  return { cells, msgs, strip: s && s.textContent }
})
;(async () => {
  const { browser, page, consoleMsgs } = await L.open()
  const ed = () => L.editorValue(page)
  const actCol = () => page.evaluate(() => document.querySelector('.ssg-body-cell[aria-selected="true"]')?.getAttribute('data-ssg-col-key'))
  // 1. 顧客を空にして Enter
  let n0 = await L.logLen(page)
  await L.dblclickCell(page, 3, 'customer') // id 4
  await page.keyboard.press('Control+A'); await page.keyboard.press('Backspace')
  await page.keyboard.press('Tab') // rep
  await page.keyboard.press('Enter'); await page.waitForTimeout(250)
  console.log('1 log', JSON.stringify(await L.getLog(page, n0)))
  console.log('1 err', JSON.stringify(await errInfo(page)), 'activeCol', await actCol(), 'editor', JSON.stringify(await ed()), 'focus', JSON.stringify(await L.active(page)))
  await page.screenshot({ path: '../shots/t3-error.png' })
  // 打つとすぐ消えるか
  await page.keyboard.type('新', { delay: 30 }); await page.waitForTimeout(150)
  console.log('1b after type err', JSON.stringify(await errInfo(page)))
  await page.keyboard.press('Backspace'); await page.waitForTimeout(150)
  console.log('1c after backspace err', JSON.stringify(await errInfo(page)))
  // 2. エラーのままほかの行を押す
  n0 = await L.logLen(page)
  await L.clickCell(page, 8, 'customer'); await page.waitForTimeout(250)
  console.log('2 log', JSON.stringify(await L.getLog(page, n0)), 'activeCol', await actCol(), 'editing row', await page.evaluate(() => document.querySelector('.ssg-body-row--row-editing')?.getAttribute('data-row-index')), 'editor', JSON.stringify(await ed()))
  // 3. エラーのまま表の外(Mantine の TextInput)を押す
  n0 = await L.logLen(page)
  await page.click('[data-testid="memo-input"]'); await page.waitForTimeout(250)
  console.log('3 log', JSON.stringify(await L.getLog(page, n0)), 'focus', JSON.stringify(await L.active(page)), 'editing row', await page.evaluate(() => document.querySelector('.ssg-body-row--row-editing')?.getAttribute('data-row-index')))
  await page.keyboard.type('メモ')
  console.log('3b memo value', await page.inputValue('[data-testid="memo-input"]'), 'focus', JSON.stringify(await L.active(page)))
  // 4. 保存ボタン(stopRowEdit)
  n0 = await L.logLen(page)
  await page.click('[data-testid="save-button"]'); await page.waitForTimeout(400)
  console.log('4 log', JSON.stringify(await L.getLog(page, n0)), 'msg', await page.textContent('[data-testid="message"]').catch(() => null), 'focus', JSON.stringify(await L.active(page)))
  console.log('rows id4', JSON.stringify(await L.rowById(page, 4)))
  // 5. 帯のメッセージを押すとその欄へ
  const msgBtn = await page.$('[data-ssg-row-edit-strip] button:not([data-ssg-row-edit-button])')
  if (msgBtn) { await msgBtn.click(); await page.waitForTimeout(200) }
  console.log('5 after click msg activeCol', await actCol(), 'editor', JSON.stringify(await ed()), 'focus', JSON.stringify(await L.active(page)))
  await page.keyboard.type('北斗物産', { delay: 20 })
  await page.keyboard.press('Enter'); await page.waitForTimeout(300)
  console.log('5 log', JSON.stringify(await L.getLog(page, n0)))
  console.log('rows id4', JSON.stringify(await L.rowById(page, 4)))
  console.log('console', JSON.stringify(consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text))))
  await browser.close()
})()
