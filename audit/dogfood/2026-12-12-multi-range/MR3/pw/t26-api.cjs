const { open, snapshot } = require('./lib.cjs')
const R = (s) => JSON.stringify(s.ranges) + ' | ' + (s.bar || '').replace(/^.*?(セル [A-Z])/, '$1')
;(async () => {
  const { browser, page, logs } = await open('n=2000&f=excel')
  // ボタン(selectRanges + focus)
  await page.getByRole('button', { name: '日付と金額の列を選ぶ' }).click(); await page.waitForTimeout(300)
  console.log('button', R(await snapshot(page)), 'focus in grid', await page.evaluate(() => !!document.activeElement?.closest('.ssg-root')))
  await page.keyboard.press('Delete'); await page.waitForTimeout(400)
  console.log('delete after button', JSON.stringify(await page.evaluate(() => { const by = {}; window.__diff().forEach((c) => (by[c.key] = (by[c.key] || 0) + 1)); return by })))
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300)
  // はみ出し・逆向き・重なり
  await page.evaluate(() => window.__grid.selectRanges([
    { type: 'cell', range: { start: { row: 5, col: 6 }, end: { row: 2, col: 3 } } },
    { type: 'cell', range: { start: { row: 1990, col: 6 }, end: { row: 2500, col: 20 } } },
    { type: 'row', startRow: 3, endRow: 4 },
    { type: 'cell', range: { start: { row: 5, col: 6 }, end: { row: 2, col: 3 } } },
  ]))
  await page.waitForTimeout(200)
  console.log('clamp/reverse/dup', R(await snapshot(page)), JSON.stringify(await page.evaluate(() => window.__grid.getActiveCell?.() ?? null)))
  // 全部はみ出す範囲
  await page.evaluate(() => window.__grid.selectRanges([{ type: 'cell', range: { start: { row: 5000, col: 1 }, end: { row: 5001, col: 1 } } }, { type: 'col', startCol: 2, endCol: 2 }]))
  console.log('out of bounds', R(await snapshot(page)))
  // 空
  await page.evaluate(() => window.__grid.selectRanges([]))
  console.log('empty', R(await snapshot(page)), 'active', await page.evaluate(() => !!document.querySelector('.ssg-active-cell-overlay')))
  // 105 個
  await page.evaluate(() => window.__grid.selectRanges(Array.from({ length: 105 }, (_, i) => ({ type: 'cell', range: { start: { row: i, col: 1 }, end: { row: i, col: 1 } } }))))
  const s = await snapshot(page)
  console.log('105', s.ranges.length, JSON.stringify(s.ranges[0]), s.bar.replace(/^.*?(セル [A-Z])/, '$1'))
  // getSelectionRanges の戻りをそのまま渡す
  const roundtrip = await page.evaluate(() => { const g = window.__grid; g.selectRanges([{ type: 'col', startCol: 1, endCol: 1 }, { type: 'row', startRow: 3, endRow: 3 }]); const a = g.getSelectionRanges(); g.selectRanges([]); g.selectRanges(a); return JSON.stringify(a) === JSON.stringify(g.getSelectionRanges()) })
  console.log('roundtrip', roundtrip)
  // 返り値が凍結されているか / 書き換えると中身が変わるか
  const mut = await page.evaluate(() => { const g = window.__grid; const a = g.getSelectionRanges(); try { a[0].startCol = 5; a.push({ type: 'row', startRow: 0, endRow: 0 }) } catch (e) { return 'frozen: ' + e.message } return JSON.stringify(g.getSelectionRanges()) })
  console.log('mutate', mut)
  console.log(logs.filter((l) => !l.includes('vite') && !l.includes('DevTools')).join('\n'))
  await browser.close()
})()
