const { open, sleep, waitIdle } = require('./helpers.cjs')
;(async () => {
  const { browser, page } = await open({ path: process.env.P || '/' })
  await page.evaluate(() => { if (window.__serverConfig) window.__serverConfig.failMode = 'off' })
  await sleep(1500); await waitIdle(page, 800)
  const g = process.env.G || '__grid'
  const act = () => page.evaluate(() => { const a = document.activeElement; return a ? (a.tagName + '.' + a.className).slice(0, 60) : null })
  // 列フィルターのチップの ×
  await page.evaluate((g) => window[g].current.applyState({ filters: { columnFilters: { rank: { kind: 'set', mode: 'exclude', values: ['C'] }, industry: { kind: 'set', mode: 'include', values: ['IT'] } } } }), g)
  await sleep(1200)
  const chips = await page.$$eval('.ssg-filter-chip', (els) => els.map((e) => e.className + ' | ' + e.textContent))
  console.log('chips', chips)
  await page.locator('.ssg-filter-chip').first().locator('.ssg-filter-chip-clear').click(); await sleep(500)
  console.log('col chip x active:', await act())
  await page.locator('.ssg-filter-chip').first().locator('.ssg-filter-chip-clear').click(); await sleep(500)
  console.log('last col chip x active:', await act())
  if (process.env.ADV !== '0') {
    await page.evaluate((g) => window[g].current.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'rank', filter: { kind: 'set', mode: 'include', values: ['S'] } }] } } }), g)
    await sleep(1200)
    await page.locator('.ssg-filter-chip--advanced .ssg-filter-chip-clear').click(); await sleep(500)
    console.log('adv chip x active (only chip):', await act())
    await page.evaluate((g) => window[g].current.applyState({ filters: { columnFilters: { industry: { kind: 'set', mode: 'include', values: ['IT'] } }, advancedFilter: { join: 'and', items: [{ columnKey: 'rank', filter: { kind: 'set', mode: 'include', values: ['S'] } }] } } }), g)
    await sleep(1200)
    console.log('chips2', await page.$$eval('.ssg-filter-chip', (els) => els.map((e) => e.className)))
    await page.locator('.ssg-filter-chip--advanced .ssg-filter-chip-clear').click(); await sleep(500)
    console.log('adv chip x active (with col chip):', await act())
  }
  await browser.close()
})()
