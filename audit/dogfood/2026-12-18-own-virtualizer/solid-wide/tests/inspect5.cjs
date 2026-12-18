const { chromium } = require('playwright')
;(async () => {
  const url = process.argv[2]
  const b = await chromium.launch()
  const p = await b.newPage({ viewport: { width: 1400, height: 800 } })
  await p.goto(url)
  await p.waitForSelector('.ssg-scroll-container', { timeout: 60000 })
  await p.waitForTimeout(1500)
  const h = p.locator('[role="columnheader"][data-ssg-col-key="customer"]')
  await h.hover()
  await h.locator('button[aria-haspopup="menu"]').click()
  await p.locator('.ssg-menu-item', { hasText: '列の表示' }).click()
  await p.waitForTimeout(1500)
  const pop = await p.evaluate(() => {
    const dlg = document.querySelector('[role="dialog"]')
    return dlg ? dlg.outerHTML.slice(0, 5000) : 'none'
  })
  console.log(pop)
  await p.screenshot({ path: '/tmp/df-vc/toolpanel.png' })
  await b.close()
})()