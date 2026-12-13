const { open, rowRects, checkRows } = require('./lib.cjs')
;(async () => {
  const mode = process.argv[2] ?? 'signal'
  const { browser, page, consoleMsgs } = await open(`http://localhost:5805/?rows=${mode}`)
  const html = await page.evaluate(() => {
    const row = document.querySelector('.ssg-body-row[data-row-index="0"]')
    return row.outerHTML.slice(0, 2000)
  })
  console.log(html)
  const rects = await rowRects(page)
  console.log(rects.slice(0, 12))
  console.log(checkRows(rects))
  await page.screenshot({ path: `/tmp/dogfood-rh/RH5/shots/smoke-${mode}.png` })
  console.log(consoleMsgs.join('\n'))
  await browser.close()
})()
