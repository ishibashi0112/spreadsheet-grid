// ツリー: 閉じた親を含む範囲・集計の行・Delete・コピー・行番号
const { open, cellBox, ctrlClick, ctrlDrag, drag, snapshot, rowHeaderBox, visibleRowKeys } = require('./lib.cjs')
const R = (s) => JSON.stringify(s.ranges) + ' | ' + (s.bar || '').replace(/.*セル /, 'セル ')
;(async () => {
  const { browser, page, logs } = await open('f=tree')
  let vis = await visibleRowKeys(page)
  console.log(vis.slice(0, 6).map((v) => v.key).join(' '))
  // 科目 A-営業一部-売上高 を閉じる(行の中の開閉の印)
  const tog = page.locator('.ssg-body-row[data-pane="center"][data-row-key="A-営業一部-売上高"] .ssg-tree-toggle')
  await tog.click(); await page.waitForTimeout(400)
  vis = await visibleRowKeys(page)
  console.log('after close:', vis.slice(0, 6).map((v) => v.key).join(' '))
  const k = (i) => vis[i].key
  // 1) 普通のクリック: 行 3 の金額
  await page.mouse.click(...Object.values(await cellBox(page, k(3), 'amount')))
  // 2) Ctrl+ドラッグ: 閉じた親(index 1)の摘要〜担当 から index 2 まで
  await ctrlDrag(page, await cellBox(page, k(0), 'memo'), await cellBox(page, k(2), 'owner'))
  // 3) Ctrl+行番号: 閉じた親
  await ctrlClick(page, ...Object.values(await rowHeaderBox(page, 'A-営業一部-売上高')))
  const s = await snapshot(page)
  console.log('ranges', R(s), '\naria', s.selectedCount, s.selectedCells.join(' '))
  console.log('selectedRows', JSON.stringify(await page.evaluate(() => window.__grid.getSelectedRows().map((r) => r.id))))
  await page.screenshot({ path: '../shots/t5-tree.png' })
  await page.keyboard.press('Delete'); await page.waitForTimeout(400)
  const d = await page.evaluate(() => window.__diff())
  console.log('delete', d.length, JSON.stringify(d.map((c) => `${c.id}.${c.key}`)))
  // 閉じた子が消されていないか
  const kids = await page.evaluate(() => window.__rows().filter((r) => r.parentId === 'A-営業一部-売上高').filter((r) => r.memo === '' || r.amount === null).length)
  console.log('closed children cleared:', kids)
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300)
  // コピー(行がそろう 2 つ: 閉じた親の行 と 子の行)
  await page.mouse.click(...Object.values(await rowHeaderBox(page, k(0))))
  await ctrlClick(page, ...Object.values(await rowHeaderBox(page, k(2))))
  await page.keyboard.press('Control+c'); await page.waitForTimeout(300)
  console.log('copy rows:', JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())))
  console.log('export rangeIndex0', JSON.stringify(await page.evaluate(() => window.__grid.getExportData({ scope: 'selection', rangeIndex: 0 }).rows.map(r => r.map(c => c?.text ?? c)))))
  console.log(logs.filter((l) => !l.includes('vite') && !l.includes('DevTools')).join('\n'))
  await browser.close()
})()
