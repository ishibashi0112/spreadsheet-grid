const { chromium } = require('playwright')
;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 } })
  const logs = []
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`))
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`))
  await page.goto('http://localhost:5791/')
  await page.waitForSelector('.ssg-root')
  await page.waitForTimeout(800)
  const html = await page.evaluate(() => {
    const cell = document.querySelector('.ssg-body-cell')
    const row = cell?.closest('[role="row"]')
    const hdr = document.querySelector('[role="columnheader"]')
    const rh = document.querySelector('.ssg-row-header-cell')
    return { cell: cell?.outerHTML.slice(0, 600), row: row?.outerHTML.slice(0, 400), hdr: hdr?.outerHTML.slice(0, 600), rh: rh?.outerHTML.slice(0,400), bar: document.querySelector('.ssg-bottom-bar, [class*="bottom"]')?.outerHTML.slice(0, 800) }
  })
  console.log(JSON.stringify(html, null, 2))
  await page.screenshot({ path: '/tmp/dogfood-mr/MR1/shots/00-initial.png' })
  console.log(logs.join('\n'))
  await browser.close()
})()
