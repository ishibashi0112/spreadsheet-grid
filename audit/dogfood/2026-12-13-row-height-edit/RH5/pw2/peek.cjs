const { open } = require('../pw/lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await open(process.argv[2])
  console.log(await page.evaluate(() => document.querySelector('h1')?.textContent), await page.evaluate(() => [...document.querySelectorAll('.ssg-body-row[data-row-index]')].slice(0, 3).map((e) => e.getAttribute('data-row-key') + ' ' + e.getAttribute('data-pane'))))
  console.log(await page.evaluate(() => document.querySelector('.ssg-body-row[data-row-index]').outerHTML.slice(0, 600)))
  console.log(consoleMsgs.slice(0, 5).map((m) => m.slice(0, 300)))
  await browser.close()
})()
