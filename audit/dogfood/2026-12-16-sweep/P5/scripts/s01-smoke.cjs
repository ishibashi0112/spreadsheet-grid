const { open, dumpLogs } = require('./lib.cjs')
;(async () => {
  for (const hash of ['stock', 'orders', 'arrivals', 'arrivals-latest']) {
    const { browser, page, logs } = await open(hash)
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `/tmp/dogfood/P5/shots/smoke-${hash}.png` })
    const info = await page.evaluate(() => ({
      rows: document.querySelectorAll('.ssg-body-row').length,
      firstRow: document.querySelector('.ssg-body-row')?.outerHTML.slice(0, 400),
    }))
    console.log('==', hash, JSON.stringify(info).slice(0, 600))
    console.log(dumpLogs(logs, (l) => !l.includes('[vite]')))
    await browser.close()
  }
})()
