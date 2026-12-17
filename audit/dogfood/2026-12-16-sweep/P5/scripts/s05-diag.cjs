const { open, cell, dumpLogs } = require('./lib.cjs')
;(async () => {
  const { browser, page, logs } = await open('diag')
  await cell(page, '1', 'name').dblclick(); await page.keyboard.type('zz'); await page.keyboard.press('Enter'); await page.waitForTimeout(400)
  console.log(dumpLogs(logs, (l) => !l.includes('[vite]')).slice(0, 1500))
  await browser.close()
})()
