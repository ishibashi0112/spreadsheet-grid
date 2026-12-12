const L = require('./lib.cjs')
;(async () => {
  const { browser, page } = await L.open()
  await page.click('[data-testid="open-modal"]'); await page.waitForSelector('.mantine-Modal-content .ssg-body-cell'); await page.waitForTimeout(500)
  await page.screenshot({ path: '/tmp/dogfood-mr/MR1/shots/14-modal-open.png' })
  console.log(await page.evaluate(() => { const c = document.querySelector('.mantine-Modal-content [data-row-key="D6"] [data-ssg-col-key="price"]'); const r = c.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2); return [r.left, r.top, r.width, r.height, h?.className, window.innerHeight] }))
  await browser.close()
})()
