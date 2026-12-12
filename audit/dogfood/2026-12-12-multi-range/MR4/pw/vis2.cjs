const L = require('./lib.cjs')
;(async () => {
  for (const theme of ['light', 'dark']) {
    const { browser, page, logs } = await L.open(`?fail=0&delay=50-80&theme=${theme}`, { viewport: { width: 1700, height: 720 }, dsf: 1 })
    await page.waitForSelector('[role="row"][data-row-index="10"] [data-ssg-col-key="name"]')
    await page.waitForTimeout(700)
    await L.drag(page, 1, 'code', 3, 'contact')
    await L.drag(page, 2, 'name', 5, 'prefecture', 'Control')
    await L.click(page, 7, 'rank', 'Control')
    await L.drag(page, 6, 'creditLimit', 7, 'sales', 'Control')
    await page.mouse.move(1650, 700)
    await page.waitForTimeout(300)
    console.log(theme, JSON.stringify(await page.evaluate(() => window.__mr4.grid.current?.getSelectionRanges?.() ?? null)), await L.bottomBar(page))
    await page.screenshot({ path: `../shots/vis2-${theme}.png`, clip: { x: 0, y: 100, width: 1400, height: 620 } })
    console.log('noise', JSON.stringify(L.noise ? L.noise(logs) : logs))
    await browser.close()
  }
})()
