const { open, sleep, waitLoaded } = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await open({ query: process.env.Q || '' })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const out = {}
  const metrics = async () => { const { metrics } = await cdp.send('Performance.getMetrics'); return Object.fromEntries(metrics.map((x) => [x.name, x.value])) }
  try {
    await page.waitForFunction(() => document.querySelectorAll('.ssg-body-row[data-row-key]').length > 0, null, { timeout: 20000 })
    await page.evaluate(() => { if (window.__serverConfig) { window.__serverConfig.minDelay = 30; window.__serverConfig.maxDelay = 60 } else { window.__delay = 40 } })
    await sleep(800)
    const area = await page.locator('.ssg-scroll-container').boundingBox()
    await page.mouse.move(area.x + 600, area.y + 300)
    for (let rep = 0; rep < 3; rep++) {
      const m0 = await metrics()
      const s0 = Date.now()
      for (let i = 0; i < 40; i++) { await page.mouse.wheel(0, 360); await sleep(50) }
      const m1 = await metrics()
      const d = (k) => +(((m1[k] - m0[k]) * 1000) / 40).toFixed(1)
      out[`wheel${rep}`] = { script: d('ScriptDuration'), style: d('RecalcStyleDuration'), layout: d('LayoutDuration'), task: d('TaskDuration'), wallPerStep: (Date.now() - s0) / 40, styleCount: (m1.RecalcStyleCount - m0.RecalcStyleCount) / 40, layoutCount: (m1.LayoutCount - m0.LayoutCount) / 40 }
    }
    out.nodes = (await metrics()).Nodes
  } catch (e) { out.error = String(e.stack || e) }
  console.log(JSON.stringify(out))
  await browser.close()
})()
