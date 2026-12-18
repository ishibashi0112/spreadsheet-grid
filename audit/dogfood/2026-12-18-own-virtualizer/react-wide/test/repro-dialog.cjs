// ダイアログを閉じて開き直したときの欠けの再現(手の違い別)
const { chromium } = require('playwright')
const path = require('path')
const [url, nArg = '3'] = process.argv.slice(2)
const DLG = '[data-testid=dialog] .ssg-root'
;(async () => {
  const browser = await chromium.launch()
  const res = {}
  for (let i = 0; i < Number(nArg); i++) {
    for (const v of ['scrollLeft', 'wheel', 'tab', 'click-only']) {
      const context = await browser.newContext({ viewport: { width: 1400, height: 900 } })
      await context.addInitScript({ path: path.join(__dirname, 'page-helpers.js') })
      const page = await context.newPage()
      await page.goto(url)
      await page.waitForSelector('[data-testid=grid-panel] .ssg-scroll-container')
      await page.locator('[data-testid=open-dialog]').click()
      await page.evaluate((r) => window.__h.settle(r, {}), DLG)
      const sc = await page.evaluate(() => { const b = document.querySelector('[data-testid=dialog] .ssg-scroll-container').getBoundingClientRect(); return { x: b.left + 300, y: b.top + 150 } })
      if (v === 'scrollLeft') await page.evaluate(() => { document.querySelector('[data-testid=dialog] .ssg-scroll-container').scrollLeft = 1500 })
      if (v === 'wheel') { await page.mouse.move(sc.x, sc.y); await page.mouse.wheel(1500, 0) }
      if (v === 'tab' || v === 'click-only') {
        await page.mouse.click(sc.x, sc.y)
        if (v === 'tab') for (let k = 0; k < 15; k++) await page.keyboard.press('Tab')
      }
      await page.evaluate((r) => window.__h.settle(r, { prevLeft: 0, waitChange: 20 }), DLG)
      const before = await page.evaluate((r) => window.__h.collect(r), DLG)
      await page.locator('[data-testid=close-dialog]').click()
      await page.waitForTimeout(100)
      await page.locator('[data-testid=open-dialog]').click()
      await page.evaluate((r) => window.__h.settle(r, {}), DLG)
      const after = await page.evaluate((r) => window.__h.collect(r), DLG)
      await page.waitForTimeout(1000)
      const later = await page.evaluate((r) => window.__h.collect(r), DLG)
      const k = v
      res[k] = res[k] || []
      res[k].push(`${before.scroll.left}->${after.scroll.left} gaps=${JSON.stringify(after.headerGaps)} first=${after.headers.center[0]} later=${later.headerGaps.length ? 'blank' : 'ok'}`)
      await context.close()
    }
  }
  console.log(JSON.stringify(res, null, 1))
  await browser.close()
})()