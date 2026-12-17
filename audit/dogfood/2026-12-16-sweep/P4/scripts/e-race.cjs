const { open, sleep, waitLoaded, serverLog } = require('./lib.cjs')
const mode = process.argv[2] || 'header'
;(async () => {
  const { browser, page, consoleMsgs } = await open()
  const out = { mode }
  try {
    await waitLoaded(page)
    await sleep(500)
    out.hasQueue = await page.evaluate(() => Array.isArray(window.__serverConfig.delayQueue))
    await page.evaluate(() => { window.__serverConfig.ignoreAbort = true })
    const n0 = (await serverLog(page)).length
    if (mode === 'header') {
      await page.evaluate(() => { window.__serverConfig.delayQueue = [2500, 300] })
      const inp = page.locator('[data-ssg-header-filter-key="name"] input').last()
      await inp.click()
      await page.keyboard.insertText('山田'); await page.keyboard.press('Enter')
      await sleep(700)
      await inp.fill(''); await page.keyboard.insertText('佐藤'); await page.keyboard.press('Enter')
    } else if (mode === 'state') {
      await page.evaluate(() => { window.__serverConfig.delayQueue = [2500, 300] })
      await page.evaluate(() => window.__grid.current.applyState({ sort: [{ columnKey: 'annualSales', direction: 'desc' }] }))
      await sleep(700)
      await page.evaluate(() => window.__grid.current.applyState({ sort: [{ columnKey: 'annualSales', direction: 'asc' }] }))
    } else if (mode === 'refresh') {
      // 古い取り直しの答えが、新しい取り直しの後に届く
      await page.evaluate(() => { window.__serverConfig.delayQueue = [2500, 300] })
      await page.click('[data-testid="refresh"]')
      await sleep(400)
      await page.evaluate(() => { window.__customers[0].name = '新しい名前' })
      await page.click('[data-testid="refresh"]')
    }
    await sleep(4000)
    const log = (await serverLog(page)).slice(n0)
    out.log = log.map((e) => `${e.at | 0} ${e.type} ${e.startIndex}-${e.endIndex} ${e.result} total=${e.total} ${JSON.stringify(e.query).slice(0, 120)}`)
    out.final = await page.evaluate(() => ({
      counts: window.__grid.current.getRowCounts(),
      names: [...document.querySelectorAll('.ssg-body-row[data-row-key] [data-ssg-col-key="name"]')].slice(0, 6).map((e) => e.textContent),
      sales: [...document.querySelectorAll('.ssg-body-row[data-row-key] [data-ssg-col-key="annualSales"]')].slice(0, 4).map((e) => e.textContent),
      filters: window.__grid.current.getState().filters.columnFilters,
      sort: window.__grid.current.getState().sort,
      refetching: !!document.querySelector('.ssg-root--refetching'),
    }))
    out.expectedSato = await page.evaluate(() => window.__customers.filter((c) => c.name.includes('佐藤')).length)
    await page.screenshot({ path: `/tmp/dogfood/P4/shots/95-race-${mode}.png` })
  } catch (e) { out.error = String(e.stack || e) }
  out.console = consoleMsgs.filter((m) => !m.includes('[vite]') && !m.includes('React DevTools') && !m.includes('find の replace'))
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
})()
