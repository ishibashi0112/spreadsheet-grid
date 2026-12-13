// Esc(エディタの中)・取消ボタン・チェックボックスの欄・外のボタンの取消
const L = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await L.open()
  const dump = async (label, n0) => console.log(`--- ${label}\n log=${JSON.stringify(await L.getLog(page, n0))}\n active=${JSON.stringify(await L.active(page))} strip=${JSON.stringify((await L.stripInfo(page))?.text)}`)

  // A: 2 つの欄を直してから、3 つ目の欄のエディタの中で Esc
  let n0 = await L.logLen(page)
  await L.dblclickCell(page, 4, 'customer') // id 5
  await page.keyboard.press('Control+A'); await page.keyboard.type('テスト顧客A')
  await page.keyboard.press('Tab'); await page.waitForTimeout(100)
  await page.keyboard.press('Tab'); await page.waitForTimeout(100) // orderDate
  await page.keyboard.press('Tab'); await page.waitForTimeout(100) // dueDate
  await page.keyboard.press('Tab'); await page.waitForTimeout(100) // qty
  await page.keyboard.press('Control+A'); await page.keyboard.type('77')
  console.log('cells before esc:', await L.cellText(page, 4, 'customer'), await L.cellText(page, 4, 'qty'))
  await page.keyboard.press('Escape'); await page.waitForTimeout(250)
  await dump('A: Esc in qty editor', n0)
  console.log('cells after esc:', await L.cellText(page, 4, 'customer'), await L.cellText(page, 4, 'qty'), 'rows:', JSON.stringify(await L.rowById(page, 5)))

  // B: 取消ボタンをマウスで押す
  n0 = await L.logLen(page)
  await L.dblclickCell(page, 4, 'customer')
  await page.keyboard.press('Control+A'); await page.keyboard.type('テスト顧客B')
  await page.keyboard.press('Tab'); await page.waitForTimeout(100)
  const cancelBtn = await page.$('[data-ssg-row-edit-button="cancel"]')
  const bb = await cancelBtn.boundingBox()
  await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(250)
  await dump('B: click 取消', n0)
  console.log('cell after cancel:', await L.cellText(page, 4, 'customer'))

  // C: チェックボックスの欄。Tab でたどり着いて Space
  n0 = await L.logLen(page)
  await L.dblclickCell(page, 4, 'status')
  await page.waitForTimeout(150)
  await page.keyboard.press('Tab'); await page.waitForTimeout(150)
  const actCell = await page.evaluate(() => { const a = document.querySelector('[aria-selected="true"]'); return a && a.getAttribute('data-ssg-col-key') })
  console.log('active cell col after Tab from status:', actCell)
  await page.screenshot({ path: '../shots/t2-checkbox-field.png' })
  await page.keyboard.press('Space'); await page.waitForTimeout(200)
  await dump('C: Space on checkbox field', n0)
  console.log('rows confirmed:', (await L.rowById(page, 5)).confirmed, 'cell checkbox:', await page.evaluate(() => { const c = document.querySelector('.ssg-body-row[data-row-index="4"] [data-ssg-col-key="confirmed"] input'); return c && c.checked }))
  // マウスでチェックボックスを押す
  const cb = await page.evaluate(() => { const c = document.querySelector('.ssg-body-row[data-row-index="4"] [data-ssg-col-key="confirmed"]'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
  console.log('checkbox cell box', JSON.stringify(cb))
  await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  await dump('C2: Esc', n0)
  console.log('rows confirmed after esc:', (await L.rowById(page, 5)).confirmed)

  // D: 外の「編集を取消」ボタン(stopRowEdit({cancel:true}))
  n0 = await L.logLen(page)
  await L.dblclickCell(page, 4, 'customer')
  await page.keyboard.press('Control+A'); await page.keyboard.type('テスト顧客D')
  await page.click('[data-testid="cancel-edit"]'); await page.waitForTimeout(300)
  await dump('D: outside cancel button', n0)
  console.log('cell after D:', await L.cellText(page, 4, 'customer'), 'rows:', (await L.rowById(page, 5)).customer)

  console.log('console', JSON.stringify(consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text))))
  await browser.close()
})()
