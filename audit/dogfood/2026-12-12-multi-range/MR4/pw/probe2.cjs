const L = require('./lib.cjs')
;(async () => {
  const { browser, page } = await L.open('?fail=0&delay=50-80')
  await page.waitForTimeout(1000)
  const info = await page.evaluate(() => {
    const h = document.querySelector('[role="columnheader"]')
    const hs = [...document.querySelectorAll('[role="columnheader"]')].map((e) => [...e.attributes].map((a) => `${a.name}=${a.value}`).join(' ')).slice(0, 4)
    const rh = document.querySelector('[role="rowheader"]')
    return { hs, rh: rh && [...rh.attributes].map((a) => `${a.name}=${a.value}`) }
  })
  console.log(JSON.stringify(info, null, 1))
  await browser.close()
})()
