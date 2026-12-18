// 1 フレームごとに scrollLeft を動かし続け、その直後(描いた後)の中央の欠けを数える。
// 使い方: node fastscroll.cjs <label> <URL> [dsf] [回数]
const { chromium } = require('playwright')
const path = require('path')
const fs = require('fs')
const [label, url, dsfArg = '1', nArg = '2'] = process.argv.slice(2)
const MAIN = '[data-testid=grid-panel] .ssg-root'
;(async () => {
  const browser = await chromium.launch()
  const out = []
  for (let i = 0; i < Number(nArg); i++) {
    const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: Number(dsfArg) })
    await context.addInitScript({ path: path.join(__dirname, 'page-helpers.js') })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e)))
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    await page.goto(url)
    await page.waitForSelector(MAIN + ' .ssg-scroll-container')
    await page.evaluate((r) => window.__h.settle(r, {}), MAIN)
    for (const [step, dy] of [[100, 0], [300, 0], [800, 0], [2500, 0], [300, 60]]) {
      const res = await page.evaluate(([r, step, dy]) => new Promise((resolve) => {
        const sc = document.querySelector(r + ' .ssg-scroll-container')
        sc.scrollLeft = 0
        sc.scrollTop = 0
        const max = sc.scrollWidth - sc.clientWidth
        let dir = 1
        let frames = 0
        let bad = 0
        let worst = 0
        const samples = []
        const tick = () => {
          setTimeout(() => {
            const q = window.__h.quickGaps(r)
            if (q.headerGap > 0 || q.rowsWithGap > 0) {
              bad++
              worst = Math.max(worst, q.headerGap)
              if (samples.length < 6) samples.push([Math.round(sc.scrollLeft), q.headerGap, q.rowsWithGap])
            }
            frames++
            let next = sc.scrollLeft + dir * step
            if (next >= max) { next = max; dir = -1 }
            if (next <= 0 && dir === -1) { resolve({ step, dy, frames, bad, worst: Math.round(worst), samples }); return }
            sc.scrollLeft = next
            if (dy) sc.scrollTop += dy
            requestAnimationFrame(tick)
          }, 0)
        }
        requestAnimationFrame(tick)
      }), [MAIN, step, dy])
      out.push({ i, ...res })
      await page.evaluate((r) => window.__h.settle(r, {}), MAIN)
    }
    out.push({ i, errors })
    await context.close()
  }
  await browser.close()
  fs.writeFileSync(path.join(__dirname, 'results', label + '.json'), JSON.stringify(out, null, 1))
  for (const o of out) console.log(label, JSON.stringify(o))
})()