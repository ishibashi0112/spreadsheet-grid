const { open, settle } = require('./lib.cjs')
;(async () => {
  const url = process.argv[2]
  const shot = process.argv[3]
  const { browser, page, consoleLog } = await open(url)
  const t = Date.now()
  await page.goto(url)
  await page.locator('.ssg-body-cell').first().waitFor({ timeout: 120000 })
  await settle(page, 5)
  console.log('loaded in', Date.now() - t, 'ms; dataMs', await page.evaluate(() => window.__dataMs))
  await page.screenshot({ path: shot })
  await page.waitForTimeout(1500)
  console.log(consoleLog.join('\n'))
  await browser.close()
})()
