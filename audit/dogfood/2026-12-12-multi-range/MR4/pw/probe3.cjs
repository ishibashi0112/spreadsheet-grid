const L = require('./lib.cjs')
;(async () => {
  const { browser, page, logs } = await L.open('?tab=client')
  await page.waitForTimeout(800)
  await L.drag(page, 0, 'prefecture', 3, 'prefecture')
  await L.drag(page, 8, 'prefecture', 9, 'prefecture', 'Control')
  await page.keyboard.press('Control+h')
  await page.waitForTimeout(300)
  const html = await page.evaluate(() => {
    const bar = document.querySelector('[class*="find-bar"], [role="search"]')
    return bar ? bar.outerHTML.replace(/style="[^"]*"/g, '').slice(0, 4000) : 'none'
  })
  console.log(html)
  await page.screenshot({ path: '../shots/probe3.png' })
  console.log(L.noise(logs).join('\n'))
  await browser.close()
})()
