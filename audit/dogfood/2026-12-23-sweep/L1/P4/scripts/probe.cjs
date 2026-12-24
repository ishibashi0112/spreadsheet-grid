const { open, sleep, waitLoaded } = require('./lib.cjs')
;(async () => {
  const { browser, page } = await open()
  await waitLoaded(page)
  const r = await page.evaluate(() => {
    const hs = [...document.querySelectorAll('[role="columnheader"]')].slice(0, 20).map((e) => ({ cls: e.className, key: e.getAttribute('data-ssg-col-key') || e.getAttribute('data-col-key'), text: e.textContent.slice(0, 20), attrs: [...e.attributes].map((a) => a.name).join(',') }))
    return hs
  })
  console.log(JSON.stringify(r, null, 1))
  await browser.close()
})()
