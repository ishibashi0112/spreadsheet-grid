const { open, rowRects, activeInfo, stripInfo, cellText, cellBox, installHelpers, events, editingCol } = require('./lib.cjs')
;(async () => {
  const mode = process.argv[2] ?? 'signal'
  const base = process.argv[3] ?? 'http://localhost:5805'
  const { browser, page, consoleMsgs } = await open(`${base}/?rows=${mode}&fail=0`)
  await installHelpers(page)
  // flow4 の 5 と同じ: 編集 → Tab → Tab(保存ボタン)→ Esc
  let b = await cellBox(page, 11, 'inspector')
  await page.mouse.dblclick(b.x, b.y)
  await page.waitForTimeout(150)
  await page.keyboard.press('Control+A')
  await page.keyboard.type('Undo1')
  await page.keyboard.press('Tab'); await page.waitForTimeout(100)
  await page.keyboard.press('Tab'); await page.waitForTimeout(100)
  console.log('focus', await activeInfo(page))
  await page.keyboard.press('Escape'); await page.waitForTimeout(150)
  console.log('after Esc on save btn', await activeInfo(page), JSON.stringify(await events(page)))
  b = await cellBox(page, 2, 'inspector')
  await page.mouse.dblclick(b.x, b.y)
  await page.waitForTimeout(150)
  console.log('dblclick row2', await activeInfo(page), await editingCol(page), JSON.stringify(await events(page)))
  await page.mouse.move(700, 500)
  for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(50) }
  await page.waitForTimeout(300)
  console.log('after wheel', await activeInfo(page), JSON.stringify(await stripInfo(page)), JSON.stringify(await events(page)))
  await browser.close()
})()
