const { open } = require('./lib.cjs')
;(async () => {
  const { browser, page } = await open(process.argv[2] || 'stock')
  const html = await page.evaluate(() => {
    const row = [...document.querySelectorAll('.ssg-body-row')].find(r => r.getAttribute('data-row-key') === 'I00001' && r.getAttribute('data-pane') !== 'left')
    return row ? row.outerHTML.slice(0, 1500) : 'none'
  })
  console.log(html)
  await browser.close()
})()
