const { open, sleep, waitLoaded, serverLog } = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await open()
  await waitLoaded(page)
  const hf = (key) => page.locator(`.ssg-header-filter-cell[data-ssg-header-filter-key="${key}"] .ssg-header-filter-input`)
  // 見出しの欄: 会社名に「山田」
  await hf('name').click()
  await page.keyboard.type('山田')
  await page.keyboard.press('Enter')
  // 年商 >= 1 億
  await hf('annualSales').click()
  await page.keyboard.type('>=100,000,000')
  await page.keyboard.press('Enter')
  // 最終受注日 範囲
  await hf('lastOrderDate').click()
  await page.keyboard.type('2025-01-01..2025-12-31')
  await page.keyboard.press('Enter')
  await sleep(1200)
  await waitLoaded(page)
  // 詳細フィルター(applyState で): 都道府県が東京都 または (ランク S かつ NOT 状態が解約)
  await page.evaluate(() => {
    window.__grid.current.applyState({
      filters: {
        advancedFilter: {
          join: 'or',
          items: [
            { columnKey: 'prefecture', filter: { kind: 'set', values: ['東京都'] } },
            { join: 'and', items: [
              { columnKey: 'rank', filter: { kind: 'set', values: ['S'] } },
              { columnKey: 'status', filter: { kind: 'set', mode: 'include', values: ['解約'] }, not: true },
            ] },
          ],
        },
      },
    })
  })
  await sleep(1200)
  await waitLoaded(page)
  const st = await page.evaluate(() => window.__grid.current.getState().filters)
  console.log('state.filters', JSON.stringify(st, null, 1))
  const log = await serverLog(page)
  const last = log.filter((e) => e.type === 'getRows' && e.result === 'ok').pop()
  console.log('last query', JSON.stringify(last.query, null, 1), 'total', last.total)
  // 自分で数え直す(擬似サーバーの関数とは別に)
  const expected = await page.evaluate(() => {
    const cs = window.__customers
    return cs.filter((c) => c.name.toLowerCase().includes('山田') && c.annualSales !== null && c.annualSales >= 100000000 && c.lastOrderDate >= '2025-01-01' && c.lastOrderDate <= '2025-12-31'
      && (c.prefecture === '東京都' || (c.rank === 'S' && c.status !== '解約'))).length
  })
  console.log('expected', expected, 'counts', JSON.stringify(await page.evaluate(() => window.__grid.current.getRowCounts())))
  await page.screenshot({ path: '/tmp/dogfood/P4/shots/02-filters.png' })
  // 詳細フィルターの画面を開く
  await page.locator('[data-testid="adv"]').click()
  await sleep(800)
  await page.screenshot({ path: '/tmp/dogfood/P4/shots/03-adv.png' })
  console.log(consoleMsgs.filter((m) => !m.includes('vite') && !m.includes('DevTools')).join('\n'))
  await browser.close()
})()
