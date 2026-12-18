// 右端までスクロールした状態で列の幅が縮む(すべての列の幅を自動調整 / 列を隠す)ときの位置
'use strict'
const { chromium } = require('playwright')
const { INIT_SCRIPT, snapshotInPage } = require('./lib.cjs')
const urls = { old: 'http://localhost:4413/', new: 'http://localhost:4414/' }
const order = (process.argv[2] || 'old,new,old,new,old,new').split(',')
;(async () => {
  const browser = await chromium.launch()
  for (const v of order) {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 800 } })
    await ctx.addInitScript(INIT_SCRIPT)
    const page = await ctx.newPage()
    const logs = []
    page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') logs.push(m.text()) })
    page.on('pageerror', (e) => logs.push('pageerror ' + e.message))
    await page.goto(urls[v])
    await page.waitForSelector('.ssg-scroll-container')
    await page.evaluate(() => window.__settle())
    await page.evaluate(() => { const sc = document.querySelector('.ssg-scroll-container'); sc.scrollLeft = sc.scrollWidth })
    await page.evaluate(() => window.__settle())
    const before = await page.evaluate(() => { const sc = document.querySelector('.ssg-scroll-container'); return [sc.scrollLeft, sc.scrollWidth] })
    const key = await page.evaluate(() => {
      const root = document.querySelector('.ssg-root')
      const lp = [...root.querySelectorAll('.ssg-header-row[data-pane="left"]')].pop()
      const L = lp.getBoundingClientRect().right
      const cells = [...root.querySelectorAll('[role="columnheader"][data-ssg-col-key]')].filter((c) => c.closest('[data-pane]').getAttribute('data-pane') === 'center')
      return cells.map((c) => [c.getAttribute('data-ssg-col-key'), c.getBoundingClientRect()]).filter(([, r]) => r.left >= L).sort((a, b) => a[1].left - b[1].left)[0][0]
    })
    const h = page.locator(`[role="columnheader"][data-ssg-col-key="${key}"]`).first()
    await h.hover()
    await h.locator('button[aria-haspopup="menu"]').click()
    const t = Date.now()
    await page.locator('.ssg-menu-item', { hasText: 'すべての列の幅を自動調整' }).click()
    await page.waitForFunction(() => Object.keys(window.__grid.getState().columnWidths).length > 10, null, { polling: 'raf', timeout: 30000 })
    const ms = Date.now() - t
    await page.evaluate(() => window.__settle())
    await page.evaluate(() => window.__settle())
    const s = await page.evaluate(snapshotInPage)
    console.log(v, 'autosize', ms + 'ms', 'before', JSON.stringify(before), 'after', JSON.stringify(s.scroll), 'panes', JSON.stringify(s.panes), 'visible', s.visibleCenter, 'gaps', JSON.stringify(s.headerGaps), s.body.rowsWithGaps, s.probeMissCount, logs.join(' / '))
    await ctx.close()
  }
  await browser.close()
})()