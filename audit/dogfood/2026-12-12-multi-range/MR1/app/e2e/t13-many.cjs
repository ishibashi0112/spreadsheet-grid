const L = require('./lib.cjs')
const show = async (page, label) => { const s = await L.snapshot(page); console.log(label.padEnd(24), s.ranges.length, 'ranges; first', L.fmtRange(s.ranges[0]), 'last', L.fmtRange(s.ranges.at(-1)), '| aria', s.selectedCount, '| bar', s.bar.filter((b) => b.startsWith('範囲') || b.includes('セル /')).join(' ')); return s }
;(async () => {
  const { browser, page, logs } = await L.open()
  const keys = ['EX-00001', 'EX-00002', 'EX-00003', 'EX-00004', 'EX-00005', 'EX-00006']
  await L.click(page, keys[0], 'applicant')
  for (let i = 1; i < 6; i++) { await L.click(page, keys[i], i % 2 ? 'dept' : 'applicant', ['Control']); await show(page, `ctrl+click #${i + 1}`) }
  // 105 個を Ctrl+クリック(実際の入力)
  await page.keyboard.press('Escape')
  const cols = ['applicant', 'dept', 'date', 'account', 'amount', 'taxType']
  const rowKeys = Array.from({ length: 17 }, (_, i) => `EX-${String(i + 1).padStart(5, '0')}`)
  let k = 0
  await page.keyboard.down('Control')
  for (const r of rowKeys) for (const c of cols) { if (k >= 105) break; const p = await L.cellCenter(page, r, c); await page.mouse.click(p.x, p.y); k++ }
  await page.keyboard.up('Control')
  await page.waitForTimeout(200)
  await show(page, `after ${k} ctrl+clicks`)
  // selectRanges で 120 個
  const res = await page.evaluate(() => {
    const g = window.__app.grid()
    const ranges = Array.from({ length: 120 }, (_, i) => ({ type: 'cell', range: { start: { row: i * 2, col: 1 }, end: { row: i * 2, col: 1 } } }))
    g.selectRanges(ranges)
    const got = g.getSelectionRanges()
    return { n: got.length, first: got[0], last: got.at(-1), active: g.getActiveCell(), sel: g.getSelection() }
  })
  console.log('selectRanges 120 ->', JSON.stringify(res))
  // はみ出し・空・行の範囲
  const res2 = await page.evaluate(() => {
    const g = window.__app.grid()
    g.selectRanges([{ type: 'row', startRow: 4990, endRow: 6000 }, { type: 'col', startCol: 7, endCol: 20 }, { type: 'cell', range: { start: { row: -5, col: -1 }, end: { row: 2, col: 2 } } }])
    const a = g.getSelectionRanges()
    g.selectRanges([])
    return { a, after: g.getSelectionRanges(), active: g.getActiveCell() }
  })
  console.log('clamp ->', JSON.stringify(res2))
  // getSelectedRows
  const rows = await page.evaluate(() => {
    const g = window.__app.grid()
    g.selectRanges([{ type: 'cell', range: { start: { row: 5, col: 1 }, end: { row: 6, col: 1 } } }, { type: 'cell', range: { start: { row: 0, col: 3 }, end: { row: 5, col: 3 } } }])
    return g.getSelectedRows().map((r) => r.id)
  })
  console.log('getSelectedRows', rows.join(','))
  await page.screenshot({ path: '/tmp/dogfood-mr/MR1/shots/13-selectRanges.png' })
  console.log(logs.join('\n'))
  await browser.close()
})()
