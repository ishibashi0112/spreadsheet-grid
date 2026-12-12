const L = require('./lib.cjs')
;(async () => {
  const { browser, page } = await L.open()
  console.log(await page.evaluate(() => document.querySelector('[data-row-key="EX-00007"] [data-ssg-col-key="approved"]').outerHTML))
  console.log(await page.evaluate(() => Object.keys(window.__app.grid().getState())))
  await browser.close()
})()
