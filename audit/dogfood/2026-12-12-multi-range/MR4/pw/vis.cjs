const L = require('./lib.cjs')
;(async () => {
  for (const theme of ['light', 'dark']) {
    const { browser, page, logs } = await L.open(`?fail=0&delay=50-80&theme=${theme}`, { viewport: { width: 1000, height: 560 }, dsf: 2 })
    await page.waitForSelector('[role="row"][data-row-index="10"] [data-ssg-col-key="name"]')
    await page.waitForTimeout(700)
    await L.drag(page, 1, 'code', 3, 'contact')
    await L.drag(page, 2, 'name', 5, 'prefecture', 'Control')
    await L.click(page, 7, 'rank', 'Control')
    await L.drag(page, 8, 'contact', 9, 'prefecture', 'Control')
    await page.mouse.move(900, 540)
    await page.waitForTimeout(300)
    await page.screenshot({ path: `../shots/vis-${theme}.png`, clip: { x: 0, y: 130, width: 700, height: 420 } })
    await browser.close()
  }
})()
