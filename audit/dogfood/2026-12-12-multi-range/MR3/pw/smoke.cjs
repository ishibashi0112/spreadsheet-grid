const { open, snapshot } = require('./lib.cjs')
;(async () => {
  const t0 = Date.now()
  const { browser, page, logs } = await open(process.argv[2] || '')
  console.log('loaded in', Date.now() - t0, 'ms')
  await page.screenshot({ path: '../shots/smoke.png' })
  const html = await page.evaluate(() => {
    const row = document.querySelector('.ssg-body-row')
    return { row: row && row.outerHTML.slice(0, 1500), bar: document.querySelector('[class*="bottom"]')?.outerHTML.slice(0, 1500), grid: document.querySelector('[role="grid"]')?.getAttributeNames().map(n=>n+'='+document.querySelector('[role="grid"]').getAttribute(n)) }
  })
  console.log(JSON.stringify(html, null, 1))
  console.log(JSON.stringify(await snapshot(page), null, 1))
  console.log(logs.join('\n'))
  await browser.close()
})()
