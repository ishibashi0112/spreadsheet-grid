const { open, sleep, waitLoaded, serverLog, cellBox } = require('./lib.cjs')
const fail = process.argv[2] === 'fail'
;(async () => {
  const { browser, page, consoleMsgs } = await open()
  const out = { fail }
  const scrollTo = (row) => page.evaluate((r) => { document.querySelector('.ssg-scroll-container').scrollTop = r * 36 }, row)
  try {
    await waitLoaded(page)
    await sleep(300)
    await page.evaluate((f) => { window.__serverConfig.minDelay = 40; window.__serverConfig.maxDelay = 60; window.__serverConfig.saveDelay = [6000, 6000]; window.__serverConfig.failSaves = f }, fail)
    const b = await cellBox(page, 2, 'city')
    await page.mouse.click(b.x + 20, b.y + b.height / 2)
    await page.keyboard.type('Evict')
    await page.keyboard.press('Enter')
    await sleep(200)
    // たくさんのブロックを読む(LRU で先頭のブロックを追い出す)
    for (let i = 1; i <= 40; i++) { await scrollTo(i * 1500); await sleep(150) }
    const n = (await serverLog(page)).filter((e) => e.type === 'getRows').length
    out.getRowsCount = n
    await scrollTo(0)
    await sleep(800)
    out.backDuringSave = await page.evaluate(() => document.querySelector('.ssg-body-row[data-row-key="2"] [data-ssg-col-key="city"]')?.textContent)
    await sleep(6000)
    out.afterSettle = await page.evaluate(() => document.querySelector('.ssg-body-row[data-row-key="2"] [data-ssg-col-key="city"]')?.textContent)
    out.db = await page.evaluate(() => window.__customers[1].city)
    for (let i = 1; i <= 40; i++) { await scrollTo(i * 1700); await sleep(120) }
    await scrollTo(0)
    await sleep(800)
    out.afterEvictAgain = await page.evaluate(() => document.querySelector('.ssg-body-row[data-row-key="2"] [data-ssg-col-key="city"]')?.textContent)
    out.getRowsFor0 = (await serverLog(page)).filter((e) => e.type === 'getRows' && e.startIndex === 0).length
    out.bars = await page.evaluate(() => [...document.querySelectorAll('.ssg-ssrm-error-bar')].map((e) => e.textContent))
    out.logs = await page.locator('[data-testid="logs"] li').allTextContents()
  } catch (e) { out.error = String(e.stack || e) }
  out.console = consoleMsgs.filter((m) => !m.includes('[vite]') && !m.includes('React DevTools') && !m.includes('find の replace'))
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
})()
