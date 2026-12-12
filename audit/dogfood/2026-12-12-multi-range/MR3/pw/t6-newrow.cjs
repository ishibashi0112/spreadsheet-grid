// 入力行: 入力行をまたぐ範囲・入力行の Ctrl+クリック・Delete・貼り付け
const { open, cellBox, ctrlClick, ctrlDrag, drag, snapshot, rowHeaderBox, visibleRowKeys } = require('./lib.cjs')
const R = (s) => JSON.stringify(s.ranges) + ' | ' + (s.bar || '').replace(/.*セル /, 'セル ')
;(async () => {
  const { browser, page, logs } = await open('f=newRow&n=30')
  await page.waitForTimeout(300)
  await page.evaluate(() => window.__grid.scrollToBottom())
  await page.waitForTimeout(500)
  let vis = (await visibleRowKeys(page)).filter((v) => v.y > 210 && v.y < 820)
  console.log(vis.slice(-4).map((v) => `${v.idx}:${v.key}:${v.cls}`).join(' '))
  const n = vis.length
  const last = vis[n - 1] // 入力行
  const newRowCell = async (col) => { const b = await page.locator(`.ssg-body-row[data-pane="center"][data-ssg-new-row] [data-ssg-col-key="${col}"]`).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
  // 1) 普通のクリック: 最初の行
  await page.mouse.click(...Object.values(await cellBox(page, vis[0].key, 'memo')))
  // 2) Ctrl+ドラッグ: 下から 3 行目 → 入力行
  await ctrlDrag(page, await cellBox(page, vis[n - 3].key, 'memo'), await newRowCell('owner'))
  let s = await snapshot(page)
  console.log('A drag into new row:', R(s), 'aria', s.selectedCount)
  await page.screenshot({ path: '../shots/t6-newrow-a.png' })
  // 3) Ctrl+クリック: 入力行のセル
  await ctrlClick(page, ...Object.values(await newRowCell('memo')))
  s = await snapshot(page)
  console.log('B ctrl-click new row:', R(s))
  await page.screenshot({ path: '../shots/t6-newrow-b.png' })
  // Delete
  const c0 = await page.evaluate(() => window.__changes.length)
  await page.keyboard.press('Delete'); await page.waitForTimeout(400)
  console.log('delete changes', c0, '->', await page.evaluate(() => window.__changes.length), JSON.stringify((await page.evaluate(() => window.__diff())).map((c) => `${c.id}.${c.key}`)))
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300)
  // 入力行から始めて上へ Ctrl+ドラッグ(最後の範囲が入力行にかかる)
  await page.mouse.click(...Object.values(await cellBox(page, vis[0].key, 'memo')))
  await ctrlDrag(page, await newRowCell('memo'), await cellBox(page, vis[n - 4].key, 'amount'))
  s = await snapshot(page)
  console.log('C drag from new row up:', R(s))
  // 1 セルのコピーを貼る
  await page.evaluate(() => navigator.clipboard.writeText('貼り付け'))
  const c1 = await page.evaluate(() => window.__changes.length)
  await page.keyboard.press('Control+v'); await page.waitForTimeout(500)
  const d = await page.evaluate(() => window.__diff())
  console.log('paste changes', c1, '->', await page.evaluate(() => window.__changes.length), JSON.stringify(d.map((c) => `${c.id}.${c.key}=${typeof c.after === 'object' ? 'ROW' : c.after}`)))
  s = await snapshot(page)
  console.log('after paste:', R(s), 'rows', await page.evaluate(() => window.__rows().length))
  await page.screenshot({ path: '../shots/t6-newrow-c.png' })
  console.log(logs.filter((l) => !l.includes('vite') && !l.includes('DevTools')).join('\n'))
  await browser.close()
})()
