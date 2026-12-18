// タブの隠す / 出すの前にした操作で、出し直した後に列が欠けるかを見分ける。
// 使い方: node repro-tab2.cjs <URL> [回数]
const { chromium } = require('playwright')
const path = require('path')
const [url, nArg = '1'] = process.argv.slice(2)
const MAIN = '[data-testid=grid-panel] .ssg-root'

const settle = (page, o = {}) => page.evaluate(([r, o]) => window.__h.settle(r, o), [MAIN, o])
const setLeft = async (page, x) => {
  await page.evaluate((x) => {
    document.querySelector('[data-testid=grid-panel] .ssg-root .ssg-scroll-container').scrollLeft = x
  }, x)
  await settle(page, { prevLeft: -1, waitChange: 0 })
}
const openMenu = async (page, key) => {
  await page.evaluate((k) => {
    const g = window.__grid
    g.scrollToCell(0, g.getColIndex(k), { align: 'center' })
  }, key)
  await settle(page)
  const hb = await page.evaluate((k) => {
    const b = document.querySelector(`[data-testid=grid-panel] [role=columnheader][data-ssg-col-key="${k}"]`).getBoundingClientRect()
    return { x: b.left + b.width / 2, y: b.bottom - 10 }
  }, key)
  await page.mouse.click(hb.x, hb.y, { button: 'right' })
  await page.waitForSelector('.ssg-menu-item')
}

const PRE = {
  none: async () => {},
  widen: async (page) => {
    await page.locator('[data-testid=widen]').click()
    await settle(page)
  },
  autosize: async (page) => {
    await openMenu(page, 'category')
    await page.locator('.ssg-menu-item', { hasText: 'すべての列の幅を自動調整' }).click()
    await settle(page)
  },
  group: async (page) => {
    await page.locator('[data-testid=toggle-group]').click()
    await settle(page)
    await page.locator('[data-testid=toggle-group]').click()
    await settle(page)
  },
  hideRange: async (page) => {
    await page.locator('[data-testid=toggle-range]').click()
    await settle(page)
    await page.locator('[data-testid=toggle-range]').click()
    await settle(page)
  },
  moveCol: async (page) => {
    await page.locator('[data-testid=move-col]').click()
    await settle(page)
  },
  clickCell: async (page) => {
    const b = await page.evaluate(() => {
      const c = document.querySelector('[data-testid=grid-panel] .ssg-body-row[data-pane=center] [data-ssg-col-key=category]').getBoundingClientRect()
      return { x: c.left + 10, y: c.top + 10 }
    })
    await page.mouse.click(b.x, b.y)
    await settle(page)
  },
  sidebar: async (page) => {
    await page.locator('[data-testid=toggle-sidebar]').click()
    await settle(page)
    await page.locator('[data-testid=toggle-sidebar]').click()
    await settle(page)
  },
  groupClose: async (page) => {
    await page.evaluate(() => window.__grid.scrollToCell(0, window.__grid.getColIndex('c015'), { align: 'center' }))
    await settle(page)
    await page.locator('[data-testid=grid-panel] .ssg-col-group-cell[data-ssg-col-group="g-q1"] button[aria-expanded]').click()
    await settle(page)
    await page.locator('[data-testid=grid-panel] .ssg-col-group-cell[data-ssg-col-group="g-q1"] button[aria-expanded]').click()
    await settle(page)
  },
}

;(async () => {
  const browser = await chromium.launch()
  const only = process.env.PRE ? process.env.PRE.split(',') : Object.keys(PRE)
  for (let i = 0; i < Number(nArg); i++) {
    for (const pre of only) {
      const context = await browser.newContext({ viewport: { width: 1400, height: 900 } })
      await context.addInitScript({ path: path.join(__dirname, 'page-helpers.js') })
      const page = await context.newPage()
      await page.goto(url)
      await page.waitForSelector(MAIN + ' .ssg-scroll-container')
      await settle(page)
      await PRE[pre](page)
      await setLeft(page, 5000)
      await page.evaluate(() => {
        const sc = document.querySelector('[data-testid=grid-panel] .ssg-root .ssg-scroll-container')
        window.__scrollLog = []
        sc.addEventListener('scroll', () => window.__scrollLog.push(Math.round(sc.scrollLeft) + (sc.clientWidth === 0 ? '(hidden)' : '')))
      })
      await page.locator('[data-testid=tab-other]').click()
      await page.waitForSelector('[data-testid=other-panel]')
      await settle(page)
      if (process.env.RESIZE_HIDDEN) {
        await page.setViewportSize({ width: 1000, height: 900 })
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      }
      const hidden = await page.evaluate((r) => window.__h.collect(r), MAIN)
      await page.locator('[data-testid=tab-grid]').click()
      await settle(page)
      const d = await page.evaluate((r) => window.__h.collect(r), MAIN)
      const log = await page.evaluate(() => window.__scrollLog.join(','))
      const rec = {}
      if (process.env.RECOVER && d.headerGaps.length) {
        await page.waitForTimeout(1500)
        let x = await page.evaluate((r) => window.__h.collect(r), MAIN)
        rec.wait = x.headerGaps.length ? 'blank' : 'ok'
        const sc = await page.evaluate(() => { const b = document.querySelector('[data-testid=grid-panel] .ssg-scroll-container').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + 200 } })
        await page.mouse.move(sc.x, sc.y)
        await page.mouse.wheel(0, 200)
        await settle(page)
        x = await page.evaluate((r) => window.__h.collect(r), MAIN)
        rec.vwheel = (x.headerGaps.length ? 'blank' : 'ok') + '@top' + x.scroll.top
        await page.mouse.wheel(10, 0)
        await settle(page, { prevLeft: x.scroll.left, waitChange: 30 })
        x = await page.evaluate((r) => window.__h.collect(r), MAIN)
        rec.hwheel = (x.headerGaps.length ? 'blank' : 'ok') + '@' + x.scroll.left
      }
      console.log(
        JSON.stringify({ i, pre, scrollEvents: log, hiddenFirst: hidden.headers.center[0], left: d.scroll.left, first: d.headers.center[0], last: d.headers.center.at(-1), headerGaps: d.headerGaps, rowGapCount: d.rowGapCount, ...rec }),
      )
      await context.close()
    }
  }
  await browser.close()
})()