// AI の道具: get_view / read_selection(maxCells の分け方)/ エクスポートの rangeIndex
const L = require('./lib.cjs')
;(async () => {
  const { browser, page, logs } = await L.open('?fail=0&delay=50-80&maxCells=10')
  await page.waitForSelector('[role="row"][data-row-index="16"] [data-ssg-col-key="name"]')
  await page.waitForTimeout(800)
  await L.drag(page, 0, 'name', 1, 'contact') // 4 セル
  await L.drag(page, 4, 'name', 6, 'contact', 'Control') // 6 セル
  await L.drag(page, 10, 'prefecture', 13, 'rank', 'Control') // 8 セル(最後)
  const ex = (name, input) => page.evaluate(([n, i]) => window.__mr4.agent.execute(n, i), [name, input])
  console.log('get_view', JSON.stringify(await ex('customers_get_view', {}), null, 0).slice(0, 3000))
  console.log('read_selection', JSON.stringify(await ex('customers_read_selection', {})))
  // 範囲が 1 つ
  await L.click(page, 2, 'name')
  console.log('get_view single', JSON.stringify((await ex('customers_get_view', {}))).match(/"selection".*?"rowCounts"|"activeCell".*$/)?.[0]?.slice(0, 500))
  console.log('read_selection single', JSON.stringify(await ex('customers_read_selection', {})))
  // 行の範囲と列の範囲
  await L.rowHeaderClick(page, 3)
  await L.rowHeaderClick(page, 8, 'Control')
  await L.headerClick(page, 'rank', 'Control')
  console.log('ranges rows+col', JSON.stringify(await L.ranges(page)))
  console.log('bar', await L.bottomBar(page))
  const rsel = await ex('customers_read_selection', {})
  console.log('read_selection rows+col', JSON.stringify(rsel).slice(0, 2500))
  const gv = await ex('customers_get_view', {})
  console.log('get_view rows+col ranges', JSON.stringify({ selection: gv.selection, ranges: gv.ranges, activeCell: gv.activeCell }))
  // エクスポート
  const exp = await page.evaluate(() => {
    const g = window.__mr4.grid.current
    return {
      n: g.getSelectionRanges().length,
      r0: g.getExportData({ scope: 'selection', rangeIndex: 0 }),
      r5: g.getExportData({ scope: 'selection', rangeIndex: 5 }),
      rm1: g.getExportData({ scope: 'selection', rangeIndex: -1 }),
      all: (() => { const d = g.getExportData({ scope: 'selection' }); return { cols: d.columns.map((c) => c.key), rows: d.rows.length, unloaded: d.unloadedRows } })(),
    }
  })
  console.log('export r0 rows', exp.r0.rows.length, 'cols', exp.r0.columns.map((c) => c.key).join(','))
  console.log('export r5', JSON.stringify(exp.r5).slice(0, 300))
  console.log('export r-1', JSON.stringify(exp.rm1).slice(0, 300))
  console.log('export all', JSON.stringify(exp.all))
  console.log(L.noise(logs).join('\n'))
  await browser.close()
})()
