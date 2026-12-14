const { open, sleep, waitIdle } = require('./helpers.cjs')
const hook = require('./printhook.cjs')
;(async () => {
  const { browser, page } = await open({ init: hook })
  await page.evaluate(() => { window.__serverConfig.failMode = 'off'; window.__serverConfig.minDelay = 20; window.__serverConfig.maxDelay = 40 })
  await sleep(1500); await waitIdle(page, 400)
  await page.mouse.move(600, 600)
  for (let i = 0; i < 58; i++) { await page.mouse.wheel(0, 3600); await sleep(120) }
  await waitIdle(page, 400)
  for (const run of [1, 2, 3]) {
    await page.evaluate(() => {
      window.__t = {}; window.__t.start = performance.now()
      window.__grid.current.print({ title: '多い' }).then((r) => { window.__t.resolved = performance.now(); window.__t.r = r })
    })
    await page.waitForSelector('dialog[open] button')
    await page.evaluate(() => { window.__t.ok = performance.now() })
    await page.locator('dialog[open] button', { hasText: '印刷する' }).click()
    await page.waitForFunction(() => window.__t.resolved, null, { timeout: 60000 })
    const t = await page.evaluate(() => { const rec = window.__prints.at(-1); return { okToIframe: Math.round(rec.t - window.__t.ok), okToPrint: Math.round(rec.tPrint - window.__t.ok), okToResolve: Math.round(window.__t.resolved - window.__t.ok), r: window.__t.r } })
    console.log('run', run, JSON.stringify(t))
    await sleep(1000)
  }
  await browser.close()
})()
