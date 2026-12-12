const { open } = require('./lib.cjs')
;(async () => {
  const { browser, page } = await open('f=label&n=20000')
  const idx = await page.evaluate(() => window.__rows().findIndex((r) => r.id === 'L-2026-05'))
  console.log('idx', idx)
  await page.evaluate((i) => window.__grid.scrollToRow(i - 3), idx); await page.waitForTimeout(500)
  console.log(await page.evaluate(() => [...document.querySelectorAll('[data-ssg-label-row]')].map((e) => e.outerHTML.slice(0, 400)).join('\n')))
  await browser.close()
})()
