const { open, waitRows, sleep } = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await open('fail=0')
  await waitRows(page)
  await sleep(500)
  await page.screenshot({ path: '/tmp/dogfood-rh/RH4/shots/smoke-server.png' })
  const info = await page.evaluate(() => {
    const row = document.querySelector('.ssg-body-row[data-row-index="0"]')
    return { html: row?.outerHTML.slice(0, 1500), rowCount: document.querySelectorAll('.ssg-body-row[data-row-index]').length }
  })
  console.log(JSON.stringify(info, null, 1))
  await page.goto(page.url().replace(/#.*/, '') + '#client')
  await page.reload()
  await page.waitForSelector('.ssg-body-row[data-row-index="0"]')
  await sleep(500)
  await page.screenshot({ path: '/tmp/dogfood-rh/RH4/shots/smoke-client.png' })
  console.log(consoleMsgs.join('\n'))
  await browser.close()
})()
