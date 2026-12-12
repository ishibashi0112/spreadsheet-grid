const { open, cellBox, ctrlClick, ctrlDrag, drag, snapshot, colHeaderBox, visibleRowKeys } = require('./lib.cjs')
const R = (s) => JSON.stringify(s.ranges) + ' | ' + (s.bar || '').replace(/^.*?(セル [A-Z])/, '$1')
;(async () => {
  const { browser, page, logs } = await open('n=20000&f=pinnedCols', { viewport: { width: 760, height: 700 } })
  const vis = (await visibleRowKeys(page)).filter((v) => v.y > 220 && v.y < 600)
  const k = (i) => vis[i].key
  await page.mouse.click(...Object.values(await cellBox(page, k(0), 'date')))
  // 横に流す
  await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollLeft = 400 }); await page.waitForTimeout(400)
  console.log('scrollLeft', await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollLeft))
  // 流した先のセル(金額)を Ctrl+クリック、固定列(状態・右)を Ctrl+ドラッグ、伝票番号(左固定)→ 中央へ Ctrl+ドラッグ
  await ctrlClick(page, ...Object.values(await cellBox(page, k(2), 'amount')))
  await ctrlDrag(page, await cellBox(page, k(4), 'id'), await cellBox(page, k(5), 'owner'))
  let s = await snapshot(page)
  console.log('A', R(s), '\noverlays', JSON.stringify(s.overlays))
  await page.screenshot({ path: '../shots/t19-narrow.png' })
  // 元の位置へ戻して最初の範囲(日付)の枠が出るか
  await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollLeft = 0 }); await page.waitForTimeout(400)
  s = await snapshot(page)
  console.log('B back', JSON.stringify(s.overlays))
  await page.screenshot({ path: '../shots/t19-narrow-back.png' })
  // 縦に大きく流してから Ctrl+クリックで足し、戻る
  await page.evaluate(() => window.__grid.scrollToRow(15000)); await page.waitForTimeout(500)
  const v2 = (await visibleRowKeys(page)).filter((v) => v.y > 220 && v.y < 600)
  await ctrlClick(page, ...Object.values(await cellBox(page, v2[1].key, 'memo')))
  s = await snapshot(page)
  console.log('C far', R(s))
  await page.evaluate(() => window.__grid.scrollToRow(0)); await page.waitForTimeout(500)
  s = await snapshot(page)
  console.log('D back to top overlays', s.overlays.length, 'aria', s.selectedCount)
  console.log(logs.filter((l) => !l.includes('vite') && !l.includes('DevTools')).join('\n'))
  await browser.close()
})()
