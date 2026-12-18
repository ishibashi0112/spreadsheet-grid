// タブで表を隠して出し直したときに、中央の列が今の横の位置に合っているか(白く欠けていないか)を見る。
// 使い方: node repro-tab.cjs <URL> [回数]
const { chromium } = require('playwright')
const path = require('path')
const [url, nArg = '3'] = process.argv.slice(2)
const MAIN = '[data-testid=grid-panel] .ssg-root'

;(async () => {
  const browser = await chromium.launch()
  const results = []
  for (let i = 0; i < Number(nArg); i++) {
    for (const variant of ['react-tab', 'style-only', 'react-tab-wait1s', 'then-vertical-wheel', 'then-scrollTo-api']) {
      const context = await browser.newContext({ viewport: { width: 1400, height: 900 } })
      await context.addInitScript({ path: path.join(__dirname, 'page-helpers.js') })
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(url)
      await page.waitForSelector(MAIN + ' .ssg-scroll-container')
      await page.evaluate((r) => window.__h.settle(r, {}), MAIN)
      await page.evaluate(() => {
        document.querySelector('[data-testid=grid-panel] .ssg-root .ssg-scroll-container').scrollLeft = 5000
      })
      await page.evaluate((r) => window.__h.settle(r, { prevLeft: 0, waitChange: 10 }), MAIN)
      if (variant === 'style-only') {
        // React を描き直さずに CSS だけで隠して出す
        await page.evaluate(() => {
          document.querySelector('[data-testid=grid-panel]').style.display = 'none'
        })
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
        await page.evaluate(() => {
          document.querySelector('[data-testid=grid-panel]').style.display = ''
        })
      } else {
        await page.locator('[data-testid=tab-other]').click()
        await page.waitForSelector('[data-testid=other-panel]')
        await page.locator('[data-testid=tab-grid]').click()
      }
      await page.evaluate((r) => window.__h.settle(r, {}), MAIN)
      if (variant === 'react-tab-wait1s') await page.waitForTimeout(1000)
      let after = null
      if (variant === 'then-vertical-wheel') {
        const b = await page.evaluate(() => {
          const r = document.querySelector('[data-testid=grid-panel] .ssg-root .ssg-scroll-container').getBoundingClientRect()
          return { x: r.left + r.width * 0.6, y: r.top + r.height * 0.6 }
        })
        await page.mouse.move(b.x, b.y)
        await page.mouse.wheel(0, 200)
        await page.evaluate((r) => window.__h.settle(r, { waitChange: 0 }), MAIN)
      }
      if (variant === 'then-scrollTo-api') {
        await page.evaluate(() => window.__grid.scrollToRow(30, { align: 'start' }))
        await page.evaluate((r) => window.__h.settle(r, {}), MAIN)
      }
      const d = await page.evaluate((r) => window.__h.collect(r), MAIN)
      after = { left: d.scroll.left, top: d.scroll.top, first: d.headers.center[0], last: d.headers.center.at(-1), headerGaps: d.headerGaps, rowGapCount: d.rowGapCount }
      results.push({ i, variant, ...after, errors: errors.length })
      if (i === 0 && d.headerGaps?.length) await page.screenshot({ path: path.join(__dirname, 'results', `tab-${variant}-${url.includes('4401') ? 'old' : 'new'}.png`) })
      await context.close()
    }
  }
  for (const r of results) console.log(JSON.stringify(r))
  await browser.close()
})()