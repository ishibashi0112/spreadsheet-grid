const { open } = require('./lib.cjs')
;(async () => {
  const { browser, page } = await open(process.argv[2] || 'stock')
  console.log(await page.evaluate(() => [...new Set([...document.querySelectorAll('[class*="bar"]')].map(e => e.className))].join('\n')))
  await browser.close()
})()
