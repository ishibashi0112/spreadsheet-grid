const { open, sleep, waitIdle } = require('./helpers.cjs')
;(async () => {
  const { browser, page } = await open({ dsf: 1, context: { locale: 'ja-JP' } })
  await page.evaluate(() => { window.__serverConfig.failMode = 'off' })
  await sleep(1500); await waitIdle(page, 600)
  await page.evaluate(() => window.__grid.current.applyState({ filters: { advancedFilter: { join: 'and', items: [
    { columnKey: 'industry', filter: { kind: 'set', mode: 'include', values: ['製造'] }, not: true },
    { join: 'or', items: [
      { columnKey: 'registeredAt', filter: { kind: 'dateSet', condition: { mode: 'range', from: '2025-01-01', to: '2025-03-31' }, set: null } },
      { columnKey: 'industry', filter: { kind: 'set', mode: 'include', values: ['IT'] }, not: true },
    ] },
  ] } } }))
  await sleep(1000)
  await page.evaluate(() => window.__grid.current.openAdvancedFilter()); await sleep(800)
  const box = await page.locator('.ssg-advanced-filter').boundingBox()
  await page.screenshot({ path: '../shots/27-builder-ja.png', clip: { x: box.x - 4, y: box.y - 4, width: box.width + 8, height: Math.min(box.height + 8, 700) } })
  console.log(JSON.stringify(await page.$$eval('.ssg-advanced-filter-input[type=date]', els => els.map(e => ({ w: Math.round(e.getBoundingClientRect().width), sw: e.scrollWidth, v: e.value })))))
  console.log(JSON.stringify(await page.$$eval('.ssg-advanced-filter-operator', els => els.map(e => ({ w: Math.round(e.getBoundingClientRect().width), sw: e.scrollWidth, v: e.value })))))
  await browser.close()
})()
