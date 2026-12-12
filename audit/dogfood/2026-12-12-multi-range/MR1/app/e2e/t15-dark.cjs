const L = require('./lib.cjs')
;(async () => {
  for (const scheme of ['dark', 'light']) {
    const { browser, page, logs } = await L.open({ scheme, viewport: { width: 1000, height: 520 }, scale: 2 })
    await L.drag(page, ['EX-00001', 'applicant'], ['EX-00004', 'dept'])
    await L.drag(page, ['EX-00003', 'dept'], ['EX-00006', 'date'], ['Control'])
    await L.click(page, 'EX-00008', 'note', ['Control'])
    await L.drag(page, ['EX-00002', 'id'], ['EX-00003', 'applicant'], ['Control'])
    await page.mouse.move(5, 5)
    await page.waitForTimeout(300)
    const info = await page.evaluate(() => [...document.querySelectorAll('.ssg-selection-overlay')].map((o) => { const cs = getComputedStyle(o); return `${o.className.includes('extra') ? 'extra' : 'last '} border ${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor} bg ${cs.backgroundColor}` }))
    console.log(scheme, '\n ', info.join('\n  '))
    await page.screenshot({ path: `/tmp/dogfood-mr/MR1/shots/15-${scheme}.png`, clip: { x: 0, y: 90, width: 700, height: 330 } })
    console.log(logs.join('\n'))
    await browser.close()
  }
})()
