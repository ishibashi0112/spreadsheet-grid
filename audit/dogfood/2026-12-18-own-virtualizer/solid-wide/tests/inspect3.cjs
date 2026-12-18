const { chromium } = require('playwright')
;(async () => {
  const url = process.argv[2]
  const b = await chromium.launch()
  const p = await b.newPage({ viewport: { width: 1400, height: 800 } })
  await p.goto(url)
  await p.waitForSelector('.ssg-scroll-container', { timeout: 60000 })
  await p.waitForTimeout(1500)
  const h = p.locator('[role="columnheader"][data-ssg-col-key="s02"]')
  await h.hover()
  await p.waitForTimeout(300)
  console.log(await h.evaluate((e) => e.outerHTML))
  await b.close()
})()