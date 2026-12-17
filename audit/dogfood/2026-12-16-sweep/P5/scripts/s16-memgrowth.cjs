const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://127.0.0.1:5515'
const what = process.argv[2] || 'mount'
;(async () => {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  const measure = async (tag) => {
    for (let i = 0; i < 3; i++) { await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(150) }
    const h = await cdp.send('Runtime.getHeapUsage')
    const d = await cdp.send('Memory.getDOMCounters')
    console.log(JSON.stringify({ tag, heapMB: +(h.usedSize / 1048576).toFixed(2), nodes: d.nodes, listeners: d.jsEventListeners }))
  }
  await page.goto(`${BASE}/#mount`)
  await page.locator('.ssg-root').first().waitFor(); await page.waitForTimeout(800)
  const toggle = page.locator('[data-testid=toggle]')
  if (what === 'mount') {
    // レジストリの参照を消してから測る(アプリ側の保持を除く)
    const clearReg = () => page.evaluate(() => { const p = window.__p5; for (const k of Object.keys(p)) if (k !== 'log' && k !== 'app') delete p[k]; p.log.length = 0 })
    await clearReg(); await measure('mounted x1')
    await toggle.click(); await page.locator('.ssg-root').first().waitFor({ state: 'detached' }); await clearReg(); await page.waitForTimeout(500)
    await measure('unmounted (after 1 mount)')
    for (const n of [10, 20, 30]) {
      for (let i = 0; i < 10; i++) {
        await toggle.click(); await page.locator('.ssg-root').first().waitFor(); await page.waitForTimeout(60)
        await toggle.click(); await page.locator('.ssg-root').first().waitFor({ state: 'detached' })
      }
      await clearReg(); await page.waitForTimeout(1200)
      await measure(`unmounted after ${n} more cycles`)
    }
  } else {
    const cellLoc = (k, c) => page.locator(`.ssg-body-row[data-row-key="${k}"] [data-ssg-col-key="${c}"]`).first()
    await cellLoc('I00001', process.env.COL || 'warehouse').click()
    await measure('popups 0')
    const keys = what === 'menu' ? [['Shift+F10']] : what === 'editor' ? [['F2']] : what === 'colmenu' ? [['Alt+ArrowDown']] : [['F2'], ['Shift+F10'], ['Alt+ArrowDown']]
    for (const n of [100, 200, 300]) {
      for (let i = 0; i < 100; i++) for (const [k] of keys) { await page.keyboard.press(k); await page.waitForTimeout(30); await page.keyboard.press('Escape'); await page.waitForTimeout(20) }
      await page.waitForTimeout(800)
      await measure(`${what} after ${n}`)
    }
  }
  await browser.close()
})()
