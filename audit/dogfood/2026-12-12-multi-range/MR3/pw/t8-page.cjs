// ページ送り: 2 ページ目で範囲を足す → 番号 / バー / Delete → ページ替え → selectRanges でページをまたぐ
const { open, cellBox, ctrlClick, ctrlDrag, drag, snapshot, rowHeaderBox, colHeaderBox, visibleRowKeys } = require('./lib.cjs')
const R = (s) => JSON.stringify(s.ranges) + ' | ' + (s.bar || '')
;(async () => {
  const { browser, page, logs } = await open('f=pagination&n=200000')
  await page.evaluate(() => window.__grid.setPage(1)); await page.waitForTimeout(400)
  let vis = (await visibleRowKeys(page)).filter((v) => v.y > 200 && v.y < 800)
  const k = (i) => vis[i].key
  console.log('page1 first', vis[0].key, vis[0].idx)
  await page.mouse.click(...Object.values(await cellBox(page, k(0), 'memo')))
  await ctrlDrag(page, await cellBox(page, k(2), 'amount'), await cellBox(page, k(4), 'owner'))
  // Ctrl+列見出し(このページだけになるはず)
  await ctrlClick(page, ...Object.values(await colHeaderBox(page, 'date')))
  let s = await snapshot(page)
  console.log('A', R(s), 'aria', s.selectedCount)
  const t0 = Date.now()
  await page.keyboard.press('Delete'); await page.waitForTimeout(500)
  const d = await page.evaluate(() => window.__diff())
  const byKey = {}; for (const c of d) byKey[c.key] = (byKey[c.key] || 0) + 1
  console.log('delete', d.length, JSON.stringify(byKey), 'first ids', d.slice(0, 3).map(c => c.id).join(','), 'last', d.slice(-2).map(c => c.id).join(','))
  // ほかのページの日付を消していないか
  const outside = await page.evaluate(() => { const rows = window.__rows(); let n = 0; rows.forEach((r, i) => { if ((i < 100 || i >= 200) && r.date === null) n++ }); return n })
  console.log('dates cleared outside page 2:', outside)
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300)
  s = await snapshot(page)
  console.log('after undo', R(s))
  // ページ替え
  await page.evaluate(() => window.__grid.setPage(2)); await page.waitForTimeout(400)
  s = await snapshot(page)
  console.log('B after setPage(2)', R(s))
  // 下部のページ送りのボタンで戻る
  await page.evaluate(() => window.__grid.setPage(1)); await page.waitForTimeout(300)
  vis = (await visibleRowKeys(page)).filter((v) => v.y > 200 && v.y < 800)
  await page.mouse.click(...Object.values(await cellBox(page, vis[0].key, 'memo')))
  await ctrlClick(page, ...Object.values(await cellBox(page, vis[3].key, 'memo')))
  const btn = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.closest('.ssg-bar--bottom')).map((b) => (b.getAttribute('aria-label') || b.textContent)).join(' | '))
  console.log('pager buttons', btn)
  await page.locator('.ssg-bar--bottom button[aria-label*="次"]').first().click(); await page.waitForTimeout(300)
  s = await snapshot(page)
  console.log('C after next button', R(s))
  // selectRanges でページをまたぐ
  await page.evaluate(() => window.__grid.selectRanges([
    { type: 'cell', range: { start: { row: 5, col: 4 }, end: { row: 6, col: 4 } } },
    { type: 'cell', range: { start: { row: 250, col: 4 }, end: { row: 251, col: 5 } } },
    { type: 'cell', range: { start: { row: 260, col: 1 }, end: { row: 260, col: 1 } } },
  ], { scrollIntoView: true }))
  await page.waitForTimeout(400)
  s = await snapshot(page)
  console.log('D selectRanges cross page', R(s), JSON.stringify(await page.evaluate(() => window.__grid.getPageInfo())))
  // 範囲をまたいで (99 行目 → 100 行目) Shift で広げる
  console.log(logs.filter((l) => !l.includes('vite') && !l.includes('DevTools')).join('\n'))
  await browser.close()
})()
