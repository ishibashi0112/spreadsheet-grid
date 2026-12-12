const { open } = require('./lib.cjs')
;(async () => {
  const { browser, page, logs } = await open(process.argv[2] || '')
  const out = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.ssg-body-row')].slice(0, 4).map((r) => r.outerHTML.slice(0, 900))
    const hdr = [...document.querySelectorAll('[role="columnheader"]')].slice(0, 3).map((r) => r.outerHTML.slice(0, 500))
    return { rows, hdr }
  })
  console.log(out.rows.join('\n\n'))
  console.log(out.hdr.join('\n\n'))
  await browser.close()
})()
