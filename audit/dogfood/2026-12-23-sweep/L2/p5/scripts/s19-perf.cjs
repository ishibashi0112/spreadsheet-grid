const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://127.0.0.1:5515'
;(async () => {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  const out = {}
  // 初回の描画(マウント試験の切り替えで測る)
  await page.goto(`${BASE}/#mount`); await page.locator('.ssg-root').first().waitFor(); await page.waitForTimeout(1000)
  const toggle = page.locator('[data-testid=toggle]')
  const mounts = []
  for (let i = 0; i < 5; i++) {
    await toggle.click(); await page.locator('.ssg-root').first().waitFor({ state: 'detached' }); await page.waitForTimeout(300)
    const t = await page.evaluate(() => new Promise((res) => { const t0 = performance.now(); document.querySelector('[data-testid=toggle]').click(); const chk = () => { if (document.querySelector('.ssg-body-row')) requestAnimationFrame(() => res(performance.now() - t0)); else requestAnimationFrame(chk) }; chk() }))
    mounts.push(Math.round(t)); await page.waitForTimeout(300)
  }
  out.mountMs = mounts
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const timed = async (fn) => page.evaluate(`(async () => { const s = window.__p5.stock; const g = s.grid(); const t0 = performance.now(); ${fn}; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return Math.round(performance.now() - t0) })()`)
  // スクロール(縦 40 段・1 段ごとに 2 フレーム)
  await page.evaluate(() => { const e = document.querySelector('.ssg-scroll-container'); e.setAttribute('data-p5-scroller', '1') })
  const scroll = await page.evaluate(async () => {
    const e = document.querySelector('[data-p5-scroller]'); const res = []
    for (const axis of ['v', 'h']) {
      const t0 = performance.now(); let long = 0
      for (let i = 1; i <= 40; i++) {
        const s = performance.now()
        if (axis === 'v') e.scrollTop = (e.scrollHeight - e.clientHeight) * i / 40; else e.scrollLeft = (e.scrollWidth - e.clientWidth) * i / 40
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        const d = performance.now() - s; if (d > long) long = d
      }
      res.push({ axis, totalMs: Math.round(performance.now() - t0), worstStepMs: Math.round(long) })
      e.scrollTop = 0; e.scrollLeft = 0; await new Promise((r) => setTimeout(r, 200))
    }
    return res
  })
  out.scroll = scroll
  out.collapseAll = await timed('g.collapseAllTreeRows()')
  out.expandAll = await timed('g.expandAllTreeRows()')
  out.setCells50 = await timed(`g.setCellValues(s.rows().filter(r => r.id.startsWith('I')).slice(0, 50).map(r => ({ rowKey: r.id, columnKey: 'qty', value: String((r.qty||0) + 1) })))`)
  out.undo = await timed('g.undo()')
  out.replaceAll = await page.evaluate(async () => { const g = window.__p5.stock.grid(); g.openFind({ query: 'ミニ', replace: true }); await new Promise((r) => setTimeout(r, 400)); const t0 = performance.now(); const r = await g.replaceAll('ミニS'); await new Promise((r2) => requestAnimationFrame(() => requestAnimationFrame(r2))); return [Math.round(performance.now() - t0), r.replaced] })
  console.log(JSON.stringify(out))
  await browser.close()
})()
