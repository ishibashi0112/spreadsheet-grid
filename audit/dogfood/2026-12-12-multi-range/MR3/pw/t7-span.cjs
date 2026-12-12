// セルの結合: 結合したセルの Ctrl+クリック・結合にかかる範囲・Delete・コピー・バー
const { open, cellBox, ctrlClick, ctrlDrag, drag, snapshot, rowHeaderBox, visibleRowKeys } = require('./lib.cjs')
const R = (s) => JSON.stringify(s.ranges) + ' | ' + (s.bar || '').replace(/.*セル /, 'セル ')
;(async () => {
  const { browser, page, logs } = await open('f=span&n=2000')
  await page.waitForTimeout(300)
  const vis = await visibleRowKeys(page)
  const k = (i) => vis[i].key
  // 部門の結合の範囲を調べる
  const spans = await page.evaluate(() => [...document.querySelectorAll('.ssg-body-row[data-pane="center"] [data-ssg-col-key="dept"][data-ssg-row-span]')].slice(0, 5).map((e) => `${e.closest('.ssg-body-row').getAttribute('data-row-index')}+${e.getAttribute('data-ssg-row-span')}:${e.textContent}`))
  console.log('dept spans', spans.join(' '))
  // 1) 普通のクリック: 行 0 の金額
  await page.mouse.click(...Object.values(await cellBox(page, k(0), 'amount')))
  // 2) Ctrl+クリック: 結合した部門のセル(最初の結合)
  const first = await page.locator('.ssg-body-row[data-pane="center"] [data-ssg-col-key="dept"][data-ssg-row-span]').first()
  const fb = await first.boundingBox()
  await ctrlClick(page, fb.x + fb.width / 2, fb.y + fb.height / 2)
  let s = await snapshot(page)
  console.log('A ctrl-click span:', R(s), 'aria', s.selectedCount, s.selectedCells.join(' '))
  // 3) Ctrl+ドラッグ: 結合の途中の行の 勘定科目 → 結合の外の金額(結合の中を通る)
  const spanRow = Number(spans[0].split('+')[0]); const spanLen = Number(spans[0].split('+')[1].split(':')[0])
  const colX = async (col) => { const b = await page.locator(`[role=columnheader][data-ssg-col-key="${col}"]`).first().boundingBox(); return b.x + b.width / 2 }
  const rowY = (i) => vis[i].y + 18
  await ctrlDrag(page, await cellBox(page, k(1), 'account'), { x: await colX('dept'), y: rowY(3) })
  s = await snapshot(page)
  console.log('B drag across span:', R(s), 'aria', s.selectedCount)
  console.log('overlays', JSON.stringify(s.overlays))
  await page.screenshot({ path: '../shots/t7-span.png' })
  // Delete
  await page.keyboard.press('Delete'); await page.waitForTimeout(400)
  const d = await page.evaluate(() => window.__diff())
  console.log('delete', d.length, JSON.stringify(d.map((c) => `${c.id}.${c.key}`)))
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300)
  // コピー
  await page.keyboard.press('Control+c'); await page.waitForTimeout(300)
  console.log('copy', JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())), await page.evaluate(() => [...document.querySelectorAll('.ssg-grid-notice')].map((e) => e.textContent).join()))
  console.log(logs.filter((l) => !l.includes('vite') && !l.includes('DevTools')).join('\n'))
  await browser.close()
})()
