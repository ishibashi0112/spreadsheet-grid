const { chromium } = require('playwright')
const path = require('path')
const url = process.argv[2]
;(async () => {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } })
  await context.addInitScript({ path: path.join(__dirname, 'page-helpers.js') })
  const page = await context.newPage()
  await page.goto(url)
  await page.waitForSelector('[data-testid=grid-panel] .ssg-scroll-container')
  const info = async (k) => page.evaluate((k) => {
    const h = document.querySelector(`[data-testid=grid-panel] [role=columnheader][data-ssg-col-key="${k}"]`)
    const b = h.getBoundingClientRect()
    const x = b.right - 2, y = b.top + b.height / 2
    const el = document.elementFromPoint(x, y)
    const rz = h.querySelector('.ssg-header-resize')
    const rb = rz && rz.getBoundingClientRect()
    return { k, b: [b.left, b.right, b.top, b.bottom].map(Math.round), at: el && (el.className + ' ' + (el.closest('[data-ssg-col-key]')?.getAttribute('data-ssg-col-key'))), rz: rb && [rb.left, rb.right, rb.top, rb.bottom].map(Math.round), x, y }
  }, k)
  const i1 = await info('c006'); console.log(JSON.stringify(i1))
  await page.mouse.move(i1.x, i1.y); await page.mouse.down()
  for (let s = 1; s <= 12; s++) { await page.mouse.move(i1.x + 220 * s / 12, i1.y); await page.evaluate(() => new Promise((r) => requestAnimationFrame(r))) }
  await page.mouse.up()
  await page.waitForTimeout(300)
  console.log(JSON.stringify(await info('c006')))
  const i2 = await info('c006')
  await page.mouse.move(i2.x, i2.y); await page.mouse.down()
  for (let s = 1; s <= 12; s++) { await page.mouse.move(i2.x - 170 * s / 12, i2.y); await page.evaluate(() => new Promise((r) => requestAnimationFrame(r))) }
  await page.mouse.up()
  await page.waitForTimeout(300)
  console.log(JSON.stringify(await info('c006')))
  await browser.close()
})()