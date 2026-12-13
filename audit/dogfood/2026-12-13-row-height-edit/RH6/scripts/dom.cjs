const { chromium } = require('playwright')
;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 } })
  await page.goto(`http://127.0.0.1:${process.argv[2]}/?s=${process.argv[3]||'main'}`)
  await page.waitForSelector('.ssg-body-row')
  const html = await page.evaluate(() => {
    const r = document.querySelector('[data-pane="center"].ssg-body-row[data-row-index="1"]')
    return r.outerHTML + '\n\nLEFT:' + document.querySelector('[data-pane="left"].ssg-body-row[data-row-index="1"]').outerHTML
  })
  console.log(html.slice(0, 4000))
  await browser.close()
})()
