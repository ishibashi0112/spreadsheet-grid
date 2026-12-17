const { open, sleep, waitLoaded, serverLog } = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await open()
  const out = {}
  const scrollTo = (top) => page.evaluate((t) => { const el = document.querySelector('.ssg-scroll-container'); el.scrollTop = t; return el.scrollTop }, top)
  const snap = async (label) => {
    out[label] = await page.evaluate(() => ({
      refetching: !!document.querySelector('.ssg-root--refetching'),
      counts: window.__grid.current.getRowCounts(),
      firstKeys: [...document.querySelectorAll('.ssg-body-row[data-row-key]')].slice(0, 3).map((e) => e.getAttribute('data-row-key')),
      rowsInDom: document.querySelectorAll('.ssg-body-row').length,
      bars: [...document.querySelectorAll('.ssg-ssrm-error-bar')].map((e) => e.textContent),
      buttons: [...document.querySelectorAll('.ssg-ssrm-error-bar button')].map((e) => e.textContent),
      logs: [...document.querySelectorAll('[data-testid="logs"] li')].map((e) => e.textContent),
    }))
  }
  try {
    await waitLoaded(page)
    await sleep(500)
    await page.evaluate(() => { window.__serverConfig.minDelay = 300; window.__serverConfig.maxDelay = 300 })
    const n0 = (await serverLog(page)).length
    await page.click('[data-testid="fail-reads"]')
    await scrollTo(36 * 5000)
    await sleep(1200)
    await snap('afterFailScroll')
    await page.screenshot({ path: '/tmp/dogfood/P4/shots/20-load-fail.png' })
    // ほかへ行って戻る: 失敗したブロックは取り直さない
    await scrollTo(0)
    await sleep(800)
    await scrollTo(36 * 5000)
    await sleep(1200)
    const log1 = (await serverLog(page)).slice(n0)
    out.log1 = log1.map((e) => `${e.startIndex}-${e.endIndex} ${e.result}`)
    // 失敗を止めて「再試行」ボタン
    await page.click('[data-testid="fail-reads"]')
    const bar = page.locator('.ssg-ssrm-error-bar button').first()
    out.barBtn = await bar.count()
    if (out.barBtn) { await bar.click() } else { await page.click('[data-testid="retry"]') }
    await sleep(1500)
    await snap('afterRetry')
    const log2 = (await serverLog(page)).slice(n0 + log1.length)
    out.log2 = log2.map((e) => `${e.startIndex}-${e.endIndex} ${e.result}`)
    // keep の取り直しの失敗
    await page.click('[data-testid="fail-reads"]')
    await page.click('[data-testid="refresh"]')
    await sleep(150)
    await snap('keepRefetchDuring')
    await sleep(1200)
    await snap('keepRefetchFailed')
    await page.screenshot({ path: '/tmp/dogfood/P4/shots/21-keep-fail.png' })
    await page.click('[data-testid="fail-reads"]')
    await page.evaluate(() => window.__grid.current.retryServerSideLoads())
    await sleep(1500)
    await snap('afterRetry2')
  } catch (e) { out.error = String(e.stack || e) }
  out.console = consoleMsgs.filter((m) => !m.includes('[vite]') && !m.includes('React DevTools') && !m.includes('find の replace'))
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
})()
