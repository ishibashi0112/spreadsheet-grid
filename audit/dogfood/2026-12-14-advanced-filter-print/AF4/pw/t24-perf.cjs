// 本番ビルド: 5,500 行前後の印刷の時間と、詳細フィルターの画面を開く・適用する時間
const { open, sleep, waitIdle } = require('./helpers.cjs')
const hook = require('./printhook.cjs')
;(async () => {
  const { browser, page, logs } = await open({ init: hook })
  await page.evaluate(() => {
    window.__serverConfig.failMode = 'off'; window.__serverConfig.minDelay = 20; window.__serverConfig.maxDelay = 40
    window.__long = []
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push([Math.round(e.startTime), Math.round(e.duration)]) }).observe({ type: 'longtask', buffered: true })
  })
  await sleep(1500); await waitIdle(page, 400)
  // 詳細フィルターの画面を開く時間(初回 = 遅れて読む部品)
  for (const run of [1, 2]) {
    const t = await page.evaluate(async () => {
      const t0 = performance.now(); window.__grid.current.openAdvancedFilter()
      for (let i = 0; i < 400; i++) { if (document.querySelector('.ssg-advanced-filter')) break; await new Promise(r => requestAnimationFrame(r)) }
      return Math.round(performance.now() - t0)
    })
    console.log('open builder run', run, t, 'ms')
    await page.keyboard.press('Escape'); await sleep(400)
  }
  await page.mouse.move(600, 600)
  for (let i = 0; i < 58; i++) { await page.mouse.wheel(0, 3600); await sleep(120) }
  await waitIdle(page, 400)
  const loadedRows = await page.evaluate(() => new Set(window.__serverLog.filter(e => e.result === 'ok').map(e => e.startIndex)).size * 100)
  console.log('loaded rows ~', loadedRows)
  for (const run of [1, 2]) {
    await page.evaluate(() => { window.__long = [] })
    const r = await page.evaluate(async () => {
      const t0 = performance.now()
      const p = window.__grid.current.print({ title: '多い' })
      for (let i = 0; i < 200; i++) { const b = [...document.querySelectorAll('dialog[open] button')].find(b => b.textContent.includes('印刷する')); if (b) { var tDlg = performance.now() - t0; b.click(); break } await new Promise(r => setTimeout(r, 10)) }
      const t1 = performance.now()
      const res = await p
      const rec = window.__prints.at(-1)
      return { res, dialogMs: Math.round(tDlg), afterOkToResolve: Math.round(performance.now() - t1), printCalledAt: rec?.printCalled ? 'yes' : 'no', htmlMB: +(rec?.html?.length / 1e6).toFixed(2) }
    })
    await sleep(500)
    const longs = await page.evaluate(() => window.__long)
    console.log('print run', run, JSON.stringify(r), 'long tasks', JSON.stringify(longs.filter(l => l[1] > 100)), 'max', Math.max(0, ...longs.map(l => l[1])))
    await sleep(800)
  }
  // 詳細フィルターの適用(画面で 2 条件)にかかる時間: 適用を押してから行が描かれるまで(サーバーの遅延 20〜40ms 込み)
  await page.evaluate(() => window.__grid.current.applyState({ filters: { advancedFilter: null } }))
  await sleep(800); await waitIdle(page, 400)
  for (const run of [1, 2]) {
    await page.evaluate((run) => window.__grid.current.applyState({ filters: { advancedFilter: { join: 'or', items: [{ columnKey: 'rank', filter: { kind: 'set', values: [run === 1 ? 'S' : 'A'] } }, { columnKey: 'annualSales', filter: { kind: 'number', raw: '400 万以上', parsed: { mode: 'comparison', operator: '>=', value: 4000000 } } }] } } }), run)
    await sleep(300); await waitIdle(page, 300)
    await page.evaluate(() => window.__grid.current.openAdvancedFilter()); await sleep(500)
    // 下書きの 1 つ目の行を「のどれでもない」に
    await page.locator('.ssg-advanced-filter-row').first().locator('.ssg-advanced-filter-operator').selectOption('noneOf'); await sleep(200)
    const ms = await page.evaluate(async () => {
      const n0 = window.__serverLog.length
      const t0 = performance.now()
      document.querySelector('.ssg-filter-btn-primary').click()
      for (let i = 0; i < 400; i++) { if (window.__serverLog.length > n0 && !window.__grid.current.getRowCounts().loading && document.querySelector('.ssg-body-row[data-pane=left][data-row-key]')) break; await new Promise(r => setTimeout(r, 5)) }
      return Math.round(performance.now() - t0)
    })
    console.log('apply run', run, ms, 'ms (server 20-40ms 込み)', JSON.stringify(await page.evaluate(() => window.__grid.current.getRowCounts())))
    await page.keyboard.press('Escape'); await sleep(300)
  }
  console.log(logs.filter(l => !l.includes('vite') && !l.includes('DevTools')).join('\n'))
  await browser.close()
})()
