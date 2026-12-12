const { open } = require('./lib.cjs')
;(async () => {
  const { browser, page } = await open(process.argv[2] || '')
  const out = await page.evaluate(() => {
    const r = document.querySelector('.ssg-body-row[data-pane="center"]') || [...document.querySelectorAll('.ssg-body-row')].find(r=>r.getAttribute('data-pane')!=='left')
    return r && r.outerHTML.slice(0, 1500)
  })
  console.log(out)
  await browser.close()
})()
