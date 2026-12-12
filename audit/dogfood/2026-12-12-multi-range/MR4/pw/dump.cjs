const L = require('./lib.cjs')
;(async () => {
  const { browser, page } = await L.open('?tab=client')
  const rows = await page.evaluate(() => window.__mr4.getRows().slice(0, 22).map((r, i) => `${i} ${r.name} | ${r.contact} | ${r.prefecture} | ${r.rank} | ${r.memo}`))
  console.log(rows.join('\n'))
  await browser.close()
})()
