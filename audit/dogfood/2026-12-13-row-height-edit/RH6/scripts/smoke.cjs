const { chromium } = require('playwright')
;(async () => {
  const port = process.argv[2]
  const s = process.argv[3] || 'main'
  const extra = process.argv[4] || ''
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: 1 })
  const msgs = []
  page.on('console', (m) => msgs.push(`[${m.type()}] ${m.text()}`))
  page.on('pageerror', (e) => msgs.push(`[pageerror] ${e.message}`))
  await page.goto(`http://127.0.0.1:${port}/?s=${s}${extra}`)
  await page.waitForSelector('.ssg-body-row')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `/tmp/dogfood-rh/RH6/out/smoke-${port}-${s}.png` })
  console.log(msgs.join('\n'))
  await browser.close()
})()
