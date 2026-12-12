// 自前の下部バー・<Show> の出し入れ・ハンドル・エクスポート
const L = require('./lib.cjs')
const url = process.argv[2]
;(async () => {
  const { browser, page, logs } = await L.openApp(url)
  const c = (r, k) => L.cell(page, r, k)
  const pr = async (n, extra) => { const s = await L.snap(page); console.log(n, '| bar:', s.bar ?? '-', '| my:', s.myBar ?? '-', '|', JSON.stringify(s.ranges), extra ? '| ' + JSON.stringify(extra).slice(0, 700) : '') }
  await L.click(page, await c('S00002', 'store'))
  await L.drag(page, await c('S00004', 'hours'), await c('S00005', 'memo'), 'Control')
  await L.click(page, await L.rowHeader(page, 'S00008'), 'Control')
  await pr('custom bar 3 ranges')
  const ex = await page.evaluate(() => {
    const g = window.__shift
    const one = (i) => { const d = g.getExportData({ scope: 'selection', rangeIndex: i }); return { cols: d.columns.map((c) => c.key), rows: d.rows.length, first: d.rows[0] } }
    const all = g.getExportData({ scope: 'selection' })
    return { r0: one(0), r1: one(1), r2: one(2), r9: one(9), all: { cols: all.columns.map((c) => c.key), rows: all.rows.length }, selectedRows: g.getSelectedRows().map((r) => r.id) }
  })
  await pr('export', ex)
  // selectRanges で列 2 つ(スクロール付き)
  await page.evaluate(() => window.__shift.selectRanges([
    { type: 'cell', range: { start: { row: 5000, col: 2 }, end: { row: 5002, col: 3 } } },
    { type: 'cell', range: { start: { row: 5005, col: 5 }, end: { row: 5006, col: 5 } } },
  ], { scrollIntoView: true }))
  await page.waitForTimeout(500)
  const vis = await page.evaluate(() => window.__shift.getVisibleRowRange())
  const focus = await page.evaluate(() => document.activeElement?.className)
  await pr('selectRanges far', { vis, focus })
  await page.screenshot({ path: '/tmp/dogfood-mr/MR5/shots/selectRanges-far.png' })
  // はみ出し・100 を超える
  await page.evaluate(() => window.__shift.selectRanges([{ type: 'cell', range: { start: { row: 19998, col: 5 }, end: { row: 20050, col: 50 } } }]))
  await pr('selectRanges overflow')
  await page.evaluate(() => window.__shift.selectRanges(Array.from({ length: 105 }, (_, i) => ({ type: 'cell', range: { start: { row: i * 2, col: 1 }, end: { row: i * 2, col: 1 } } }))))
  const n = await page.evaluate(() => { const r = window.__shift.getSelectionRanges(); return [r.length, JSON.stringify(r[0]), JSON.stringify(r[r.length - 1])] })
  await pr('selectRanges 105', { n })
  await page.evaluate(() => window.__shift.selectRanges([]))
  await pr('selectRanges []')
  // <Show> で外して戻す
  await page.evaluate(() => window.__shift.scrollToTop())
  await page.waitForTimeout(400)
  await L.click(page, await c('S00002', 'store'))
  await L.click(page, await c('S00005', 'hours'), 'Control')
  const before = await page.evaluate(() => window.__shift.getSelectionRanges().length)
  await page.evaluate(() => { window.__old = window.__shift; window.__setShowShift(false) })
  await page.waitForTimeout(300)
  const removed = await page.evaluate(() => { const g = window.__old; const r1 = g.getSelectionRanges(); g.selectRanges([{ type: 'col', startCol: 1, endCol: 1 }]); return { r1, r2: g.getSelectionRanges(), sel: g.getSelection() } })
  console.log('after hide', before, JSON.stringify(removed))
  await page.evaluate(() => window.__setShowShift(true))
  await page.waitForFunction(() => document.querySelectorAll('[role="gridcell"]').length > 20 && !document.querySelector('.ssg-root--loading'), null, { timeout: 15000 })
  await page.waitForTimeout(500)
  const same = await page.evaluate(() => window.__old === window.__shift)
  await pr('after show', { same })
  await L.click(page, await c('S00003', 'store'))
  await L.click(page, await c('S00006', 'hours'), 'Control')
  await pr('add after show')
  await page.keyboard.press('Delete')
  await page.waitForTimeout(300)
  const ch = await page.evaluate(() => window.__changes.splice(0).map((x) => x.changed.map((y) => `${y.id}.${y.key}`)))
  await pr('delete after show', ch)
  console.log(logs.map((l) => l.slice(0, 300)).join('\n'))
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
process.on('exit', () => {})
