const L = require('./lib.cjs')
const dump = async (page, from) => {
  const log = await page.evaluate(() => window.__app.log)
  console.log(`  onRowsChange calls: ${log.length - from}`)
  for (const e of log.slice(from)) console.log('  ' + e.diffs.map((d) => `${d.id}.${d.key}: ${JSON.stringify(d.from)} -> ${JSON.stringify(d.to)}`).join('\n  '))
  return log.length
}
const show = async (page, label) => { const s = await L.snapshot(page); console.log(label.padEnd(24), s.ranges.map(L.fmtRange).join(' '), '| active', JSON.stringify(s.active), '| aria', s.selectedCount, '| bar', s.bar.filter((b) => b.startsWith('範囲') || b.includes('セル /') || b.includes('合計')).join(' '), '| overlays', s.overlays.map((o) => (o.cls.includes('extra') ? 'x' : 'L') + o.w + 'x' + o.h).join(',')); return s }
;(async () => {
  const { browser, page, logs } = await L.open({ viewport: { width: 900, height: 700 } })
  let n = 0
  await L.drag(page, ['EX-00002', 'amount'], ['EX-00004', 'amount'])
  // 下へスクロールして足す
  await page.mouse.move(450, 400)
  for (let i = 0; i < 10; i++) { await page.mouse.wheel(0, 1500); await page.waitForTimeout(60) }
  await page.waitForTimeout(400)
  const keys = await page.evaluate(() => [...document.querySelectorAll('[data-pane="center"][data-row-key]')].map((r) => r.getAttribute('data-row-key')))
  const k1 = keys[5], k2 = keys[7]
  console.log('scrolled rows', k1, k2)
  await L.drag(page, [k1, 'amount'], [k2, 'amount'], ['Control'])
  await show(page, 'after add far')
  const sum = await page.evaluate(([k1, k2]) => { const rows = window.__app.rows(); const idx = (k) => rows.findIndex((r) => r.id === k); let s = 0; for (const i of [1, 2, 3]) s += rows[i].amount ?? 0; for (let i = idx(k1); i <= idx(k2); i++) s += rows[i].amount ?? 0; return s }, [k1, k2])
  console.log('expected sum (my calc)', sum)
  // 横に流して(備考は右固定、申請番号は左固定)固定列をまたぐ
  await page.mouse.move(450, 400); await page.mouse.wheel(600, 0); await page.waitForTimeout(300)
  await page.screenshot({ path: '/tmp/dogfood-mr/MR1/shots/12-hscroll.png' })
  const visibleCols = await page.evaluate((k) => [...document.querySelectorAll(`[data-row-key="${k}"] [data-ssg-col-key]`)].map((c) => c.getAttribute('data-ssg-col-key')), k1)
  console.log('visible cols', visibleCols.join(','))
  await L.drag(page, [k1, 'id'], [k2, 'taxType'], ['Control'])
  await show(page, 'after add across pinned')
  await page.screenshot({ path: '/tmp/dogfood-mr/MR1/shots/12-across-pinned.png' })
  // 上へ戻る
  await page.keyboard.press('Control+Home'); await page.waitForTimeout(400)
  await show(page, 'ctrl+home')
  await page.evaluate(() => window.__app.grid().scrollToRow(0)); await page.waitForTimeout(300)
  await page.screenshot({ path: '/tmp/dogfood-mr/MR1/shots/12-back-top.png' })
  console.log(logs.join('\n'))
  await browser.close()
})()
