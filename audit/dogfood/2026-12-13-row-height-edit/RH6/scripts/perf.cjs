// 本番ビルドで 100 万行の時間を測る: node perf.cjs <port> <runs>
const { chromium } = require('playwright')
;(async () => {
  const port = process.argv[2]
  const runs = Number(process.argv[3] ?? 3)
  const browser = await chromium.launch()
  const res = []
  for (let r = 0; r < runs; r++) {
    const page = await browser.newPage({ viewport: { width: 1400, height: 800 } })
    const t0 = Date.now()
    await page.goto(`http://127.0.0.1:${port}/?s=big&n=1000000`)
    await page.waitForSelector('.ssg-body-row')
    const load = Date.now() - t0
    const b = await page.locator('.ssg-body-row[data-row-index="1"] [data-ssg-col-key="name"]').first().boundingBox()
    await page.mouse.click(b.x + 10, b.y + 10)
    const end = await page.evaluate(async () => {
      const t = performance.now()
      document.querySelector('.ssg-shell').dispatchEvent(new KeyboardEvent('keydown', { key: 'End', code: 'End', ctrlKey: true, bubbles: true }))
      await new Promise((res) => { const tick = () => (document.querySelector('.ssg-body-row[data-row-index="999999"]') ? res() : requestAnimationFrame(tick)); tick() })
      await new Promise((r) => requestAnimationFrame(() => r()))
      return performance.now() - t
    })
    // 1 セルの書き込み(Ctrl+V の代わりに setCellValues ではなく Delete)
    const del = await page.evaluate(async () => {
      const t = performance.now()
      document.querySelector('.ssg-shell').dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', code: 'Delete', bubbles: true }))
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
      return performance.now() - t
    })
    // スクロール 40 回(ホイール)
    await page.mouse.move(700, 400)
    const t1 = Date.now()
    for (let i = 0; i < 40; i++) { await page.mouse.wheel(0, -3000); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r()))) }
    const wheel = Date.now() - t1
    // 並べ替え(数量で)
    const sort = await page.evaluate(async () => {
      const t = performance.now()
      window.__grid.applyState({ sort: [{ columnKey: 'qty', direction: 'asc' }] })
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
      return performance.now() - t
    })
    const mem = await page.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null)
    res.push({ load, end: Math.round(end), del: Math.round(del), wheel, sort: Math.round(sort), mem })
    await page.close()
  }
  console.log(port, JSON.stringify(res))
  await browser.close()
})()
