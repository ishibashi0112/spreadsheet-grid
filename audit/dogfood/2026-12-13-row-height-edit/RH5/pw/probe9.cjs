// 編集中の Ctrl+Z はいつ行の編集を取り消すか
const { open, activeInfo, cellText, cellBox, installHelpers, events, editingCol } = require('./lib.cjs')
;(async () => {
  const base = process.argv[2] ?? 'http://localhost:5805'
  const { browser, page } = await open(`${base}/?rows=signal&fail=0`)
  await installHelpers(page)
  const tryCase = async (label, setup) => {
    const b = await cellBox(page, 11, 'inspector')
    await page.mouse.dblclick(b.x, b.y)
    await page.waitForTimeout(150)
    await page.keyboard.press('Control+A')
    await page.keyboard.type('Undo1')
    await setup()
    const n0 = await page.evaluate(() => window.__evCount())
    const before = await activeInfo(page)
    await page.keyboard.press('Control+Z')
    await page.waitForTimeout(250)
    const ev = await events(page, n0)
    console.log(label, '| focus before:', before, '| events:', JSON.stringify(ev.map((e) => e.type + ':' + (e.reason ?? ''))), '| cell:', await cellText(page, 11, 'inspector'), '| editor:', await editingCol(page))
    // 後始末
    await page.evaluate(() => window.__rh5.grid().stopRowEdit({ cancel: true }))
    await page.waitForTimeout(150)
  }
  await tryCase('A 打った欄で Ctrl+Z', async () => {})
  await tryCase('B Tab で次の欄(打っていない)', async () => { await page.keyboard.press('Tab'); await page.waitForTimeout(80) })
  await tryCase('C 選択の欄を開いて閉じる(マウス)', async () => {
    await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(80) // 結果
    console.log('   at', await editingCol(page))
    const o = await page.$('[role="option"]:has-text("要注意")'); if (o) await o.click(); await page.waitForTimeout(120)
  })
  await tryCase('D 保存ボタンにフォーカス', async () => { for (let i = 0; i < 2; i++) { await page.keyboard.press('Tab'); await page.waitForTimeout(60) } })
  await tryCase('E 打った欄で Ctrl+Z を 2 回', async () => { await page.keyboard.press('Control+Z'); await page.waitForTimeout(100) })
  await tryCase('F Esc 1 回目はどうなる', async () => {})
  await browser.close()
})()
