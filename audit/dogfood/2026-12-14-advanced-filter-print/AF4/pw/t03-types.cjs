const { open, sleep, waitIdle } = require('./helpers.cjs')
;(async () => {
  const { browser, page, logs } = await open()
  await page.evaluate(() => { window.__serverConfig.failMode = 'off' })
  await sleep(2000); await waitIdle(page)
  await page.click('[data-testid=open-adv]')
  await sleep(800)
  const cols = ['region', 'prefecture', 'annualSales', 'employees', 'registeredAt', 'lastDealAt', 'contact']
  for (const c of cols) {
    await page.click('.ssg-advanced-filter > .ssg-advanced-filter-add .ssg-advanced-filter-add-button >> nth=0')
    await sleep(200)
    const rows = page.locator('.ssg-advanced-filter > .ssg-advanced-filter-items > .ssg-advanced-filter-item .ssg-advanced-filter-row')
    const row = rows.last()
    await row.locator('.ssg-advanced-filter-column').selectOption(c)
    await sleep(200)
    const html = await row.evaluate((el) => el.outerHTML)
    console.log('=== ' + c + '\n' + html.replace(/></g, '>\n<').slice(0, 2500))
  }
  await page.screenshot({ path: '../shots/03-types.png' })
  console.log(logs.filter(l => !l.includes('vite') && !l.includes('DevTools')).join('\n'))
  await browser.close()
})()
