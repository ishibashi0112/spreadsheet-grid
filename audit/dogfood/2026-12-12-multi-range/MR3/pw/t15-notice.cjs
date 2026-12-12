// 案内の位置: アクティブセルがグループ行 / データ行 / スクロールして見えないとき
const { open, cellBox, ctrlClick, ctrlDrag, drag, snapshot, visibleRowKeys } = require('./lib.cjs')
const notice = (page) => page.evaluate(() => [...document.querySelectorAll('.ssg-grid-notice')].map((e) => { const r = e.getBoundingClientRect(); return `${e.textContent}@${Math.round(r.x)},${Math.round(r.y)}` }).join(' | '))
const active = (page) => page.evaluate(() => { const e = document.querySelector('.ssg-active-cell-overlay'); if (!e) return 'none'; const r = e.getBoundingClientRect(); return `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}` })
const cellByIdx = async (page, idx, col) => { const b = await page.locator(`.ssg-body-row[data-pane="center"][data-row-index="${idx}"] [data-ssg-col-key="${col}"]`).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
;(async () => {
  let { browser, page } = await open('f=group&n=20000')
  // A: 最後の範囲の始まりがグループ行
  await page.mouse.click(...Object.values(await cellByIdx(page, 3, 'memo')))
  await ctrlClick(page, ...Object.values(await cellByIdx(page, 0, 'owner')))
  await page.keyboard.press('Control+c'); await page.waitForTimeout(150)
  console.log('A group-row active:', await notice(page), 'active', await active(page))
  await page.screenshot({ path: '../shots/t15-group-notice.png', clip: { x: 0, y: 160, width: 1200, height: 200 } })
  // B: 最後の範囲の始まりがデータ行
  await page.waitForTimeout(3000)
  await page.mouse.click(...Object.values(await cellByIdx(page, 0, 'owner')))
  await ctrlClick(page, ...Object.values(await cellByIdx(page, 3, 'memo')))
  await page.keyboard.press('Control+c'); await page.waitForTimeout(150)
  console.log('B data-row active:', await notice(page), 'active', await active(page))
  await page.keyboard.press('Control+x'); await page.waitForTimeout(150)
  console.log('B cut:', await notice(page))
  await browser.close()
  ;({ browser, page } = await open('n=20000'))
  // C: 範囲を足してから下へスクロールしてコピー
  const vis = await visibleRowKeys(page)
  await page.mouse.click(...Object.values(await cellBox(page, vis[0].key, 'memo')))
  await ctrlClick(page, ...Object.values(await cellBox(page, vis[3].key, 'amount')))
  await page.mouse.move(600, 500); await page.mouse.wheel(0, 3000); await page.waitForTimeout(400)
  await page.keyboard.press('Control+c'); await page.waitForTimeout(150)
  console.log('C scrolled away:', await notice(page), 'active', await active(page))
  await page.screenshot({ path: '../shots/t15-scrolled-notice.png' })
  await browser.close()
})()
