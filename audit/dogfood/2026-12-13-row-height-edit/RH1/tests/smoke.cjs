const L = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await L.open()
  await page.screenshot({ path: '../shots/01-initial.png' })
  const info = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.ssg-body-row[data-row-index]')]
    const panes = [...new Set(rows.map((r) => r.closest('[data-pane]')?.getAttribute('data-pane')))]
    const sample = rows.slice(0, 3).map((r) => r.outerHTML.slice(0, 400))
    return { count: rows.length, panes, sample }
  })
  console.log(JSON.stringify(info, null, 1))
  console.log(JSON.stringify(consoleMsgs, null, 1))
  await browser.close()
})()
