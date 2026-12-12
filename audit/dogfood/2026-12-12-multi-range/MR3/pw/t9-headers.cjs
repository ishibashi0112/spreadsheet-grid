// 列のグループ + 固定列 + 固定行 + 合計行 + 見出しのフィルター欄
const { open, cellBox, ctrlClick, ctrlDrag, drag, snapshot, rowHeaderBox, colHeaderBox, visibleRowKeys } = require('./lib.cjs')
const R = (s) => JSON.stringify(s.ranges) + ' | ' + (s.bar || '').replace(/^.*?(セル [A-Z])/, '$1')
;(async () => {
  const { browser, page, logs } = await open('f=colGroups,pinnedCols,pinnedRows,total,headerFilters&n=200000')
  await page.waitForTimeout(300)
  const vis = (await visibleRowKeys(page)).filter((v) => v.y > 250 && v.y < 760 && v.key)
  const k = (i) => vis[i].key
  const grp = async (key) => { const b = await page.locator(`[data-ssg-col-group="${key}"]`).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
  console.log('groups', await page.evaluate(() => [...document.querySelectorAll('[data-ssg-col-group]')].map((e) => e.getAttribute('data-ssg-col-group') + ':' + e.textContent).join(' ')))
  // 1) 普通のクリック
  await page.mouse.click(...Object.values(await cellBox(page, k(0), 'memo')))
  // 2) Ctrl+列のグループの見出し「分類」
  await ctrlClick(page, ...Object.values(await grp('class')))
  let s = await snapshot(page)
  console.log('A group header', R(s))
  // 3) Ctrl+ドラッグで固定列(伝票番号・左)から中央の日付へ
  await ctrlDrag(page, await cellBox(page, k(2), 'id'), await cellBox(page, k(3), 'date'))
  // 4) Ctrl+ドラッグで中央の担当 → 右固定の状態
  await ctrlDrag(page, await cellBox(page, k(5), 'owner'), await cellBox(page, k(6), 'status'))
  s = await snapshot(page)
  console.log('B pinned cross', R(s), '\noverlays', JSON.stringify(s.overlays))
  await page.screenshot({ path: '../shots/t9-a.png' })
  // 5) 固定行・合計行の上で Ctrl+クリック(足さないはず)
  const pinnedCell = await page.locator('[data-ssg-pinned-row] [data-ssg-col-key="amount"], .ssg-pinned-row [data-ssg-col-key="amount"]').first().boundingBox().catch(() => null)
  const totalCell = await page.locator('.ssg-total-row [data-ssg-col-key="amount"]').first().boundingBox().catch(() => null)
  console.log('pinned/total boxes', JSON.stringify(pinnedCell), JSON.stringify(totalCell))
  if (pinnedCell) { await ctrlClick(page, pinnedCell.x + 10, pinnedCell.y + 10); s = await snapshot(page); console.log('C ctrl-click pinned', s.ranges.length, R(s)) }
  if (totalCell) { await ctrlClick(page, totalCell.x + 10, totalCell.y + 10); s = await snapshot(page); console.log('D ctrl-click total', s.ranges.length, R(s)) }
  // 6) 見出しのフィルター欄の上で Ctrl+クリック
  const hf = await page.locator('.ssg-header-filter-row [data-ssg-header-filter-key="memo"]').first().boundingBox().catch(() => null)
  if (hf) { await ctrlClick(page, hf.x + 10, hf.y + hf.height / 2); s = await snapshot(page); console.log('E ctrl-click header filter', s.ranges.length, 'focus', await page.evaluate(() => document.activeElement?.tagName + ' ' + document.activeElement?.className)) }
  await page.keyboard.press('Escape')
  // 7) Ctrl+列見出し(右固定の状態)
  await page.mouse.click(...Object.values(await cellBox(page, k(0), 'memo')))
  await ctrlClick(page, ...Object.values(await colHeaderBox(page, 'status')))
  await ctrlClick(page, ...Object.values(await colHeaderBox(page, 'id')))
  s = await snapshot(page)
  console.log('F col headers pinned', R(s))
  await page.screenshot({ path: '../shots/t9-b.png' })
  // 横に流して(中央をスクロール)から Ctrl+クリック
  await page.evaluate(() => { const sc = document.querySelector('.ssg-scroll-container'); sc.scrollLeft = 300 })
  await page.waitForTimeout(300)
  await ctrlClick(page, ...Object.values(await cellBox(page, k(8), 'amount')))
  s = await snapshot(page)
  console.log('G after h-scroll', R(s), JSON.stringify(s.overlays.map(o => o.rect)))
  await page.screenshot({ path: '../shots/t9-c.png' })
  // 合計行と集計
  console.log('total row text', await page.evaluate(() => document.querySelector('.ssg-total-row')?.textContent))
  // Delete
  await page.keyboard.press('Delete'); await page.waitForTimeout(800)
  const d = await page.evaluate(() => window.__diff())
  const byKey = {}; for (const c of d) byKey[c.key] = (byKey[c.key] || 0) + 1
  console.log('delete', d.length, JSON.stringify(byKey))
  console.log(logs.filter((l) => !l.includes('vite') && !l.includes('DevTools')).join('\n'))
  await browser.close()
})()
