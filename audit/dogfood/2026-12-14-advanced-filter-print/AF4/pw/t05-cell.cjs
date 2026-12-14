const { open, sleep, waitIdle } = require('./helpers.cjs')
;(async () => {
  const { browser, page } = await open()
  await sleep(2500)
  console.log(await page.evaluate(() => { const r = [...document.querySelectorAll('[role=row]')]; return r.slice(1,3).map(x => x.outerHTML.slice(0, 900)).join('\n\n') }))
  await browser.close()
})()
