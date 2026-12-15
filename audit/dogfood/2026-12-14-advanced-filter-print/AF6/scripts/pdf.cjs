// 印刷の HTML を PDF にする: node scripts/pdf.cjs in.html out.pdf [landscape]
const { chromium } = require('playwright')
const fs = require('fs')
;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  await page.setContent(fs.readFileSync(process.argv[2], 'utf8'))
  await page.waitForTimeout(300)
  await page.pdf({ path: process.argv[3], format: 'A4', preferCSSPageSize: true })
  await browser.close()
})()
