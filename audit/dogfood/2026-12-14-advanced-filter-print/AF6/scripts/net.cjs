const { chromium } = require('playwright')
;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  const reqs = []
  page.on('request', (r) => { if (r.url().endsWith('.js') || r.url().includes('.js?')) reqs.push(r.url().replace(/^https?:\/\/[^/]+/, '')) })
  await page.goto(process.argv[2])
  await page.waitForTimeout(3000)
  console.log(reqs.join('\n'))
  await browser.close()
})()
