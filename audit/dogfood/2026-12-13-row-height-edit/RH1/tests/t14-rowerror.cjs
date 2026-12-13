// 行の全体のエラー(確定 + 数量 0)・列の validate(reject)・canEditCell と下書き
const L = require('./lib.cjs')
const errInfo = (page) => page.evaluate(() => {
  const cells = [...document.querySelectorAll('.ssg-body-cell--row-edit-error')].map((c) => c.getAttribute('data-ssg-col-key'))
  const s = document.querySelector('[data-ssg-row-edit-strip]')
  return { cells, strip: s && s.textContent }
})
;(async () => {
  const { browser, page, consoleMsgs } = await L.open()
  const editing = () => page.evaluate(() => document.querySelector('.ssg-body-row--row-editing')?.getAttribute('data-row-index') ?? null)
  const actCol = () => page.evaluate(() => document.querySelector('.ssg-body-cell[aria-selected="true"]')?.getAttribute('data-ssg-col-key'))
  // 1. 未確定の行(row 0)で数量を 0 にしてから 確定 を Space でオン → Enter
  let n0 = await L.logLen(page)
  await L.dblclickCell(page, 0, 'qty'); await page.keyboard.press('Control+A'); await page.keyboard.type('0')
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab') // unitPrice → status → confirmed
  console.log('1 active col', await actCol())
  await page.keyboard.press('Space'); await page.waitForTimeout(100)
  await page.keyboard.press('Enter'); await page.waitForTimeout(250)
  console.log('1 err', JSON.stringify(await errInfo(page)), 'editing', await editing(), 'activeCol', await actCol(), 'editor', JSON.stringify(await L.editorValue(page)), 'log', JSON.stringify(await L.getLog(page, n0)))
  await page.screenshot({ path: '../shots/t14-row-error.png' })
  // 2. 確定にした下書きのまま、数量の欄へ Shift+Tab で戻れるか(canEditCell は元の行 or 下書き?)
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(80); console.log('  shift+tab', i, await actCol(), JSON.stringify(await L.editorValue(page))) }
  // 帯のメッセージ(行の全体)を押す
  const m = await page.$('[data-ssg-row-edit-strip] button:not([data-ssg-row-edit-button])')
  console.log('2 strip message button?', !!m, m && await m.textContent())
  if (m) { await m.click(); await page.waitForTimeout(150); console.log('2 after click row-level msg: activeCol', await actCol(), 'editor', JSON.stringify(await L.editorValue(page))) }
  await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  // 3. 列の validate(reject): 数量 -5 で保存
  n0 = await L.logLen(page)
  await L.dblclickCell(page, 0, 'qty'); await page.keyboard.press('Control+A'); await page.keyboard.type('-5')
  await page.keyboard.press('Tab'); await page.waitForTimeout(150)
  console.log('3 after Tab with -5: cell qty', await L.cellText(page, 0, 'qty'), 'err', JSON.stringify(await errInfo(page)), 'activeCol', await actCol())
  await page.keyboard.press('Enter'); await page.waitForTimeout(250)
  console.log('3 Enter: err', JSON.stringify(await errInfo(page)), 'editing', await editing(), 'activeCol', await actCol(), 'editor', JSON.stringify(await L.editorValue(page)), 'log', JSON.stringify(await L.getLog(page, n0)))
  await page.screenshot({ path: '../shots/t14-reject.png' })
  await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  // 4. 確定の行(row 9)で 確定 をオフにしてから 数量 を直せるか
  n0 = await L.logLen(page)
  await L.dblclickCell(page, 9, 'status'); await page.keyboard.press('Tab'); await page.keyboard.press('Space'); await page.waitForTimeout(100)
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(100)
  console.log('4 after uncheck confirmed, shift+tab x2 → activeCol', await actCol(), 'editor', JSON.stringify(await L.editorValue(page)))
  await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  // 5. 金額の上限
  n0 = await L.logLen(page)
  await L.dblclickCell(page, 0, 'qty'); await page.keyboard.press('Control+A'); await page.keyboard.type('999')
  await page.keyboard.press('Enter'); await page.waitForTimeout(250)
  console.log('5 err', JSON.stringify(await errInfo(page)), 'editing', await editing())
  await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  console.log('console', JSON.stringify(consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)).map((m) => m.text.slice(0, 100))))
  await browser.close()
})()
