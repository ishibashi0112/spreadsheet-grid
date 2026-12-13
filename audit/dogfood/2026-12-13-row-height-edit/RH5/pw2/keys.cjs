// キーボードだけ: Shift+Tab の順・帯のボタンで Enter / Space・IME(1 行の欄)・Esc の 2 段
const { open, cellBox, installHelpers, events, editingCol, activeInfo, cellText } = require('../pw/lib.cjs')
;(async () => {
  const url = process.argv[2] ?? 'http://localhost:5805/?rows=signal&fail=0'
  const { browser, page, consoleMsgs } = await open(url)
  await installHelpers(page)
  const cdp = await page.context().newCDPSession(page)
  await page.evaluate(() => window.__snap())
  // A: Shift+Tab の順
  let b = await cellBox(page, 2, 'name'); await page.mouse.click(b.x, b.y); await page.keyboard.press('F2'); await page.waitForTimeout(150)
  const seq = []
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(80); seq.push(await editingCol(page)) }
  console.log('A Shift+Tab seq', seq)
  // B: 取消のボタンにフォーカスして Enter
  await page.keyboard.press('Control+A'); await page.keyboard.type('Bname') // 今は所見(note) のはず
  for (let i = 0; i < 2; i++) { await page.keyboard.press('Tab'); await page.waitForTimeout(80) }
  console.log('B focus', await activeInfo(page))
  let n0 = await page.evaluate(() => window.__evCount())
  await page.keyboard.press('Enter'); await page.waitForTimeout(250)
  console.log('B Enter on 取消 ->', JSON.stringify((await events(page, n0)).map((e) => e.type + ':' + (e.reason ?? '') + ':' + (e.changed ?? ''))), 'diff', JSON.stringify(await page.evaluate(() => window.__diff())), 'focus', await activeInfo(page))
  // C: 保存のボタンで Space
  b = await cellBox(page, 2, 'inspector'); await page.mouse.dblclick(b.x, b.y); await page.waitForTimeout(150)
  await page.keyboard.press('Control+A'); await page.keyboard.type('Cspace')
  for (let i = 0; i < 2; i++) { await page.keyboard.press('Tab'); await page.waitForTimeout(80) }
  console.log('C focus', await activeInfo(page))
  n0 = await page.evaluate(() => window.__evCount())
  await page.keyboard.press(' '); await page.waitForTimeout(250)
  console.log('C Space on 保存 ->', JSON.stringify((await events(page, n0)).map((e) => e.type + ':' + (e.reason ?? ''))), 'diff', JSON.stringify(await page.evaluate(() => window.__diff())), 'focus', await activeInfo(page))
  // D: IME(点検者 = 1 行の欄)変換中の Enter で保存しない
  await page.evaluate(() => window.__snap())
  b = await cellBox(page, 4, 'inspector'); await page.mouse.dblclick(b.x, b.y); await page.waitForTimeout(150)
  await page.keyboard.press('Control+A'); await page.keyboard.press('Delete')
  await cdp.send('Input.imeSetComposition', { text: 'やまだ', selectionStart: 3, selectionEnd: 3 })
  n0 = await page.evaluate(() => window.__evCount())
  await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', windowsVirtualKeyCode: 229, key: 'Process', code: 'Enter' })
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', windowsVirtualKeyCode: 229, key: 'Process', code: 'Enter' })
  await cdp.send('Input.insertText', { text: '山田' })
  await page.waitForTimeout(200)
  console.log('D IME confirm events', JSON.stringify(await events(page, n0)), 'value', await activeInfo(page))
  await cdp.send('Input.imeSetComposition', { text: 'たろう', selectionStart: 3, selectionEnd: 3 })
  await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', windowsVirtualKeyCode: 229, key: 'Process', code: 'Escape' })
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', windowsVirtualKeyCode: 229, key: 'Process', code: 'Escape' })
  await cdp.send('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 })
  await page.waitForTimeout(200)
  console.log('D IME Esc(変換の取消) events', JSON.stringify(await events(page, n0)), 'value', await activeInfo(page), 'editing', await editingCol(page))
  await page.keyboard.press('Enter'); await page.waitForTimeout(250)
  console.log('D Enter ->', JSON.stringify((await events(page, n0)).map((e) => e.type + ':' + (e.reason ?? ''))), 'diff', JSON.stringify(await page.evaluate(() => window.__diff())))
  // E: 1 文字ずつ打った文字が欄に残るか(Tab で移って戻る)
  b = await cellBox(page, 5, 'name'); await page.mouse.click(b.x, b.y)
  await page.keyboard.type('冷却塔 3号機', { delay: 30 })
  await page.keyboard.press('Tab'); await page.waitForTimeout(100)
  await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(100)
  console.log('E typed (打ち始め) back', await activeInfo(page))
  await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  console.log('E after Esc', await cellText(page, 5, 'name'), 'editing', await editingCol(page))
  console.log(consoleMsgs.filter((m) => !/vite|DevTools/.test(m)).map((m) => m.slice(0, 120)))
  await browser.close()
})()
