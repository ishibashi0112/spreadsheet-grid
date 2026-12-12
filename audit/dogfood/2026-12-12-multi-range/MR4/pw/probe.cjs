const L = require('./lib.cjs')
;(async () => {
  const { browser, page, logs } = await L.open('?fail=0&delay=50-80')
  await page.waitForTimeout(1500)
  const info = await page.evaluate(() => {
    const cell = document.querySelector('[role="gridcell"]')
    const row = cell.closest('[role="row"]')
    return { cellAttrs: [...cell.attributes].map((a) => `${a.name}=${a.value}`), rowAttrs: [...row.attributes].map((a) => `${a.name}=${a.value}`), bars: [...document.querySelectorAll('[class*="bar"]')].map((e) => e.className).slice(0, 20) }
  })
  console.log(JSON.stringify(info, null, 1))
  await page.screenshot({ path: '../shots/probe.png' })
  console.log(logs.join('\n'))
  await browser.close()
})()
