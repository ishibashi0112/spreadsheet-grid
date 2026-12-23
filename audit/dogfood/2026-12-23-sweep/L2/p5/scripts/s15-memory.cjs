const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://127.0.0.1:5515'
;(async () => {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  const logs = []
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text().slice(0, 300)}`))
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`))
  const cdp = await context.newCDPSession(page)
  await cdp.send('HeapProfiler.enable')
  const measure = async (tag) => {
    for (let i = 0; i < 3; i++) { await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(150) }
    const h = await cdp.send('Runtime.getHeapUsage')
    const d = await cdp.send('Memory.getDOMCounters')
    const r = { tag, heapMB: +(h.usedSize / 1048576).toFixed(2), nodes: d.nodes, listeners: d.jsEventListeners, docs: d.documents }
    console.log(JSON.stringify(r)); return r
  }
  await page.goto(`${BASE}/#mount`)
  await page.locator('.ssg-root').first().waitFor()
  await page.waitForTimeout(800)
  const toggle = page.locator('[data-testid=toggle]')
  await measure('mount: start (mounted)')
  for (let i = 0; i < 30; i++) {
    await toggle.click(); await page.locator('.ssg-root').first().waitFor({ state: 'detached' })
    await toggle.click(); await page.locator('.ssg-root').first().waitFor()
    await page.waitForTimeout(60)
  }
  await page.waitForTimeout(1500)
  await measure('mount: after 30x remount (mounted)')
  await toggle.click(); await page.locator('.ssg-root').first().waitFor({ state: 'detached' }); await page.waitForTimeout(800)
  await measure('mount: unmounted')
  await toggle.click(); await page.locator('.ssg-root').first().waitFor(); await page.waitForTimeout(800)
  // scroll
  const body = page.locator('.ssg-root [data-ssg-scroll], .ssg-root .ssg-body-viewport, .ssg-root .ssg-scroll').first()
  const scroller = await page.evaluate(() => {
    const els = [...document.querySelectorAll('.ssg-root *')].filter((e) => e.scrollHeight > e.clientHeight + 50 && getComputedStyle(e).overflowY !== 'visible')
    const e = els[0]; if (!e) return null; e.setAttribute('data-p5-scroller', '1'); return { cls: e.className, sh: e.scrollHeight, sw: e.scrollWidth, cw: e.clientWidth }
  })
  console.log('scroller', JSON.stringify(scroller))
  await measure('scroll: before')
  for (let k = 0; k < 10; k++) {
    for (let y = 0; y <= 1; y += 0.05) {
      await page.evaluate((f) => { const e = document.querySelector('[data-p5-scroller]'); e.scrollTop = (e.scrollHeight - e.clientHeight) * f; e.scrollLeft = (e.scrollWidth - e.clientWidth) * f }, y)
      await page.waitForTimeout(16)
    }
    await page.evaluate(() => { const e = document.querySelector('[data-p5-scroller]'); e.scrollTop = 0; e.scrollLeft = 0 })
    await page.waitForTimeout(50)
  }
  await page.waitForTimeout(1000)
  await measure('scroll: after 10 round trips (v+h)')
  // popups
  const cellLoc = (k, c) => page.locator(`.ssg-body-row[data-row-key="${k}"] [data-ssg-col-key="${c}"]`).first()
  await cellLoc('I00001', 'warehouse').click()
  await measure('popups: before')
  for (let i = 0; i < 100; i++) {
    await page.keyboard.press('F2'); await page.waitForTimeout(30)
    await page.keyboard.press('Escape'); await page.waitForTimeout(20)
    await page.keyboard.press('Shift+F10'); await page.waitForTimeout(30)
    await page.keyboard.press('Escape'); await page.waitForTimeout(20)
    await page.keyboard.press('Alt+ArrowDown'); await page.waitForTimeout(30)
    await page.keyboard.press('Escape'); await page.waitForTimeout(20)
  }
  await page.waitForTimeout(1000)
  const open = await page.evaluate(() => ({ menus: document.querySelectorAll('[role=menu]').length, dialogs: document.querySelectorAll('[role=dialog]').length, listboxes: document.querySelectorAll('[role=listbox]').length }))
  console.log('open popups left', JSON.stringify(open))
  await measure('popups: after 100x (select editor + context menu + column menu)')
  // column filter popover via header filter button
  for (let i = 0; i < 100; i++) {
    await page.keyboard.press('Control+f'); await page.waitForTimeout(25)
    await page.keyboard.press('Escape'); await page.waitForTimeout(20)
  }
  await page.waitForTimeout(800)
  await measure('find bar: after 100x open/close')
  console.log('--- logs'); console.log(logs.slice(0, 20).join('\n'))
  await browser.close()
})()
