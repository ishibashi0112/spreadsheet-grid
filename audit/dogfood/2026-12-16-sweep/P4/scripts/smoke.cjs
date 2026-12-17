const { open, sleep, waitLoaded } = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await open()
  await sleep(500)
  await page.screenshot({ path: '/tmp/dogfood/P4/shots/00-initial.png' })
  await waitLoaded(page)
  await sleep(600)
  await page.screenshot({ path: '/tmp/dogfood/P4/shots/01-loaded.png' })
  const info = await page.evaluate(() => {
    const row = document.querySelector('.ssg-body-row[data-row-key]')
    return {
      rows: document.querySelectorAll('.ssg-body-row[data-row-key]').length,
      firstRowHtml: row?.outerHTML.slice(0, 1500),
      counts: window.__grid.current.getRowCounts(),
    }
  })
  console.log(JSON.stringify(info, null, 1))
  console.log(consoleMsgs.join('\n'))
  await browser.close()
})()
