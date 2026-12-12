// 行グループ: グループ行を含む範囲を足す → バー / ranges / aria-selected / Delete
const { open, cellBox, ctrlClick, ctrlDrag, drag, snapshot, rowHeaderBox, colHeaderBox, visibleRowKeys } = require('./lib.cjs')
const cellByIdx = async (page, idx, col) => {
  const b = await page.locator(`.ssg-body-row[data-pane="center"][data-row-index="${idx}"] [data-ssg-col-key="${col}"]`).first().boundingBox()
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}
;(async () => {
  const { browser, page, logs } = await open('f=group&n=20000')
  await page.waitForTimeout(500)
  // 2 つ目のグループ(2532 行目あたり)を先に開閉したいので、1 つ目のグループを閉じる → 2 つ目のグループ行が index 1 に来る
  await page.locator('.ssg-body-row[data-pane="center"][data-row-index="0"] .ssg-group-toggle').click()
  await page.waitForTimeout(400)
  let vis = await visibleRowKeys(page)
  console.log(vis.slice(0, 6).map((v) => `${v.idx}:${v.key}`).join(' '))
  // 1) row 2 (2 つ目のグループの最初のデータ行) memo を普通にクリック
  let p = await cellByIdx(page, 2, 'memo'); await page.mouse.click(p.x, p.y)
  // 2) 閉じたグループ行(index 0)から index 3 まで、金額の列を Ctrl+ドラッグ
  await ctrlDrag(page, await cellByIdx(page, 0, 'amount'), await cellByIdx(page, 3, 'amount'))
  // 3) 開いているグループ行(index 1)の owner を Ctrl+クリック
  p = await cellByIdx(page, 1, 'owner'); await ctrlClick(page, p.x, p.y)
  const s = await snapshot(page)
  console.log('ranges', JSON.stringify(s.ranges), '\nbar', s.bar, '\naria', s.selectedCount, s.selectedCells.join(' '), '\noverlays', JSON.stringify(s.overlays))
  await page.screenshot({ path: '../shots/t2-group.png' })
  // コピー
  await page.keyboard.press('Control+c')
  await page.waitForTimeout(300)
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch((e) => 'ERR ' + e.message))
  console.log('clipboard:', JSON.stringify(clip))
  const toast = await page.evaluate(() => [...document.querySelectorAll('[role="status"],[role="alert"],[class*="notice"],[class*="toast"],[class*="hint"]')].map((e) => e.className + ':' + e.textContent).join(' | '))
  console.log('notice:', toast)
  await page.screenshot({ path: '../shots/t2-group-copy.png' })
  // Delete
  await page.keyboard.press('Delete')
  await page.waitForTimeout(500)
  const diff = await page.evaluate(() => window.__diff())
  console.log('delete diff', diff.length, JSON.stringify(diff.slice(0, 20)))
  // 閉じたグループの中の行が消されていないか
  console.log(logs.filter((l) => !l.includes('vite') && !l.includes('DevTools')).join('\n'))
  await browser.close()
})()
