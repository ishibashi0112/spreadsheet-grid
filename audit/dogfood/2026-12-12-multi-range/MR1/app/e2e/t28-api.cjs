const L = require('./lib.cjs')
;(async () => {
  const { browser, page, logs } = await L.open()
  const r = await page.evaluate(() => {
    const g = window.__app.grid()
    g.selectRanges([{ type: 'col', startCol: 1, endCol: 1 }, { type: 'col', startCol: 3, endCol: 3 }], { scrollIntoView: true })
    const e0 = g.getExportData({ scope: 'selection', rangeIndex: 0 })
    const e1 = g.getExportData({ scope: 'selection', rangeIndex: 1 })
    const e9 = g.getExportData({ scope: 'selection', rangeIndex: 9 })
    const eAll = g.getExportData({ scope: 'selection' })
    const csv = g.exportCsv ? g.exportCsv({ scope: 'selection' }) : '(no exportCsv)'
    return { active: g.getActiveCell(), e0: [e0.columns.length, e0.rows.length], e1: [e1.columns.length, e1.rows.length], e9: [e9.columns.length, e9.rows.length], eAll: [eAll.columns.length, eAll.rows.length], csvHead: String(csv).slice(0, 80), focus: document.activeElement?.tagName }
  })
  console.log(JSON.stringify(r))
  // focus しないで Delete
  const n0 = await page.evaluate(() => window.__app.log.length)
  await page.keyboard.press('Delete'); await page.waitForTimeout(200)
  console.log('Delete without focus: calls', (await page.evaluate(() => window.__app.log.length)) - n0)
  await page.evaluate(() => window.__app.grid().focus()); await page.keyboard.press('Delete'); await page.waitForTimeout(300)
  const d = await page.evaluate((n) => window.__app.log.slice(n).flatMap((e) => e.diffs).length, n0)
  console.log('Delete after focus(): changed cells', d)
  console.log(logs.join('\n'))
  await browser.close()
})()
