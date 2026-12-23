const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://127.0.0.1:5515'
;(async () => {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  const m = async (tag) => {
    for (let i = 0; i < 3; i++) { await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(150) }
    const d = await cdp.send('Memory.getDOMCounters')
    const inDoc = await page.evaluate(() => ({ all: document.getElementsByTagName('*').length, bodyKids: document.body.children.length, portals: [...document.body.children].map((e) => e.className || e.tagName).slice(-6) }))
    console.log(tag, JSON.stringify({ nodes: d.nodes, listeners: d.jsEventListeners, ...inDoc }))
  }
  await page.goto(`${BASE}/#${process.env.ROUTE || 'stock'}`)
  await page.locator('.ssg-root').first().waitFor(); await page.waitForTimeout(800)
  const c = page.locator(`.ssg-body-row[data-row-key="${process.env.KEY || 'I00001'}"] [data-ssg-col-key="${process.env.COL || 'warehouse'}"]`).first()
  await c.click(); await m('start')
  for (let i = 0; i < 50; i++) { await c.dblclick(); await page.waitForTimeout(40); await page.mouse.click(5, 5); await page.waitForTimeout(30); await c.click() }
  await page.waitForTimeout(600); await m('50x dblclick + outside click')
  for (let i = 0; i < 50; i++) { await page.keyboard.press('F2'); await page.waitForTimeout(40); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await page.waitForTimeout(30); await page.keyboard.press('ArrowUp') }
  await page.waitForTimeout(600); await m('50x F2 + choose (commit)')
  await browser.close()
})()
