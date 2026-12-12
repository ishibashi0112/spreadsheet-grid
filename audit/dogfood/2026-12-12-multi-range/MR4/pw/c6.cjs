// AI の道具で書いた後・go_to_row・外から rows を差し替えた後の範囲(clientSide と serverSide)
const L = require('./lib.cjs')
;(async () => {
  for (const tab of ['client', 'server']) {
    const { browser, page, logs } = await L.open(`?tab=${tab}&fail=0&delay=50-80`, { viewport: { width: 1900, height: 900 } })
    await page.waitForSelector('[role="row"][data-row-index="16"] [data-ssg-col-key="name"]')
    await page.waitForTimeout(800)
    const name = tab === 'client' ? 'my_customers' : 'customers'
    const ex = (n, i) => page.evaluate(([n, i]) => window.__mr4.agent.execute(n, i), [n, i])
    await L.drag(page, 1, 'name', 2, 'contact')
    await L.drag(page, 5, 'memo', 7, 'memo', 'Control')
    const key = await page.evaluate(() => window.__mr4.grid.current.getRowKey(3))
    const r = await ex(`${name}_set_cells`, { edits: [{ rowKey: key, column: 'memo', value: 'AI が書いた' }, { rowKey: await page.evaluate(() => window.__mr4.grid.current.getRowKey(6)), column: 'memo', value: 'AI が範囲の中に書いた' }] })
    console.log(tab, 'set_cells', JSON.stringify(r).slice(0, 300))
    await page.waitForTimeout(300)
    console.log(tab, 'ranges after set_cells', JSON.stringify(await L.ranges(page)))
    const rs = await ex(`${name}_read_selection`, {})
    console.log(tab, 'read_selection ranges rows', JSON.stringify(rs.ranges?.map((x) => x.rows)))
    const g = await ex(`${name}_go_to_row`, { rowKey: null, index: 12, column: 'rank' })
    console.log(tab, 'go_to_row', JSON.stringify(g), 'ranges', JSON.stringify(await L.ranges(page)))
    if (tab === 'client') {
      // 範囲を足してから、範囲の端の行を外から差し替える(set_cells で範囲の中の行)
      await L.drag(page, 1, 'name', 2, 'contact')
      await L.drag(page, 5, 'memo', 7, 'memo', 'Control')
      await page.keyboard.press('Control+z') // set_cells を元に戻す(rows の差し替え)
      await page.waitForTimeout(300)
      console.log(tab, 'ranges after undo of set_cells', JSON.stringify(await L.ranges(page)))
    }
    console.log(L.noise(logs).join('\n'))
    await browser.close()
  }
})()
