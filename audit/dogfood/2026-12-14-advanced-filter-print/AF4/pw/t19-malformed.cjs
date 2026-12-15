const { open, sleep, waitIdle } = require('./helpers.cjs')
;(async () => {
  const { browser, page, logs } = await open()
  await page.evaluate(() => { window.__serverConfig.failMode = 'off' })
  await sleep(1500); await waitIdle(page, 800)
  const L0 = logs.length
  const tryState = async (label, filters) => {
    const n = logs.length
    await page.evaluate((f) => window.__grid.current.applyState({ filters: f }), filters)
    await sleep(800)
    const st = await page.evaluate(() => window.__grid.current.getState().filters)
    console.log(label, '->', JSON.stringify(st))
    console.log('   console:', JSON.stringify(logs.slice(n).filter(l => !l.includes('vite'))))
  }
  await tryState('A col malformed', { columnFilters: { annualSales: { kind: 'number', value: '>= 4000000' } } })
  await tryState('B adv one malformed (or)', { advancedFilter: { join: 'or', items: [{ columnKey: 'annualSales', filter: { kind: 'number', value: '>= 4000000' } }, { columnKey: 'rank', filter: { kind: 'set', values: ['S'] } }] } })
  await tryState('C adv unknown column', { advancedFilter: { join: 'and', items: [{ columnKey: 'nope', filter: { kind: 'set', values: ['S'] } }, { columnKey: 'rank', filter: { kind: 'set', values: ['S'] } }] } })
  await tryState('D adv all malformed', { advancedFilter: { join: 'and', items: [{ columnKey: 'annualSales', filter: { kind: 'number', value: '1' } }] } })
  await tryState('E adv deep nest', { advancedFilter: { join: 'and', items: [{ join: 'or', items: [{ join: 'and', items: [{ columnKey: 'rank', filter: { kind: 'set', values: ['S'] } }, { columnKey: 'region', filter: { kind: 'select', value: '関東' } }] }, { columnKey: 'industry', filter: { kind: 'set', values: ['IT'] }, not: true }] }] } })
  await sleep(1500); await waitIdle(page, 800)
  console.log('E counts', JSON.stringify(await page.evaluate(() => window.__grid.current.getRowCounts())), 'last query', JSON.stringify(await page.evaluate(() => window.__serverLog.at(-1).query)))
  // 組み立ての画面で深いものはどう見えるか
  await page.evaluate(() => window.__grid.current.openAdvancedFilter()); await sleep(800)
  await page.screenshot({ path: '../shots/19-deep.png' })
  console.log('builder text', JSON.stringify(await page.evaluate(() => document.querySelector('.ssg-advanced-filter')?.innerText.slice(0, 600))))
  console.log('chip', JSON.stringify(await page.$$eval('.ssg-filter-chip--advanced', (e) => e.map(x => x.textContent))))
  await browser.close()
})()
