const { open, sleep, waitLoaded } = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await open()
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const out = {}
  const metrics = async () => { const { metrics } = await cdp.send('Performance.getMetrics'); const m = Object.fromEntries(metrics.map((x) => [x.name, x.value])); return m }
  const heap = async () => {
    await cdp.send('HeapProfiler.collectGarbage'); await sleep(200); await cdp.send('HeapProfiler.collectGarbage')
    const h = await cdp.send('Runtime.getHeapUsage')
    const m = await metrics()
    return { heapMB: +(h.usedSize / 1048576).toFixed(2), nodes: m.Nodes, listeners: m.JSEventListeners, docs: m.Documents }
  }
  try {
    const t0 = Date.now()
    await waitLoaded(page)
    out.firstRowsMs = Date.now() - t0
    await page.evaluate(() => { window.__serverConfig.minDelay = 30; window.__serverConfig.maxDelay = 60 })
    await sleep(500)
    out.heap0 = await heap()
    // ホイールで少しずつ(40 回 × 360px)
    const area = await page.locator('.ssg-scroll-container').boundingBox()
    await page.mouse.move(area.x + 600, area.y + 300)
    for (let rep = 0; rep < 2; rep++) {
      const m0 = await metrics()
      const s0 = Date.now()
      for (let i = 0; i < 40; i++) { await page.mouse.wheel(0, 360); await sleep(50) }
      const m1 = await metrics()
      out[`wheel${rep}`] = { scriptMsPerStep: +(((m1.ScriptDuration - m0.ScriptDuration) * 1000) / 40).toFixed(2), taskMsPerStep: +(((m1.TaskDuration - m0.TaskDuration) * 1000) / 40).toFixed(2), wall: Date.now() - s0 }
    }
    // 遠くへ飛ぶ
    for (let rep = 0; rep < 2; rep++) {
      const m0 = await metrics()
      for (let i = 0; i < 20; i++) { await page.evaluate((t) => { document.querySelector('.ssg-scroll-container').scrollTop = t }, Math.floor(Math.random() * 79000) * 36); await sleep(150) }
      const m1 = await metrics()
      out[`jump${rep}`] = { scriptMsPerJump: +(((m1.ScriptDuration - m0.ScriptDuration) * 1000) / 20).toFixed(2) }
    }
    // 長く使う: 飛ぶ・絞り込み・取り直し・並べ替え を 3 周 × 40 回
    const filters = [
      { status: { kind: 'set', mode: 'include', values: ['休眠'] } },
      { rank: { kind: 'set', mode: 'include', values: ['S'] } },
      {},
    ]
    for (let round = 0; round < 3; round++) {
      for (let i = 0; i < 40; i++) {
        const r = i % 8
        if (r === 0) await page.evaluate((f) => window.__grid.current.applyState({ filters: { globalText: '', columnFilters: f } }), filters[(i / 8) % 3 | 0])
        else if (r === 3) await page.evaluate(() => window.__grid.current.refreshServerSide())
        else if (r === 5) await page.evaluate((d) => window.__grid.current.applyState({ sort: [{ columnKey: 'annualSales', direction: d }] }), i % 16 ? 'asc' : 'desc')
        else await page.evaluate(() => { const el = document.querySelector('.ssg-scroll-container'); el.scrollTop = Math.floor(Math.random() * el.scrollHeight) })
        await sleep(250)
      }
      await page.evaluate(() => window.__grid.current.applyState({ filters: { globalText: '', columnFilters: {} }, sort: [] }))
      await sleep(1500)
      out[`heapRound${round}`] = await heap()
    }
  } catch (e) { out.error = String(e.stack || e) }
  out.console = consoleMsgs.filter((m) => !m.includes('[vite]') && !m.includes('React DevTools') && !m.includes('find の replace'))
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
})()
