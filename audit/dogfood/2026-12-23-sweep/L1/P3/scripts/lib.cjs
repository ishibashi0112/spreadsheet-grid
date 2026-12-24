const { chromium } = require('playwright')

async function open(url, { width = 1400, height = 900, logs } = {}) {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(url).origin })
  const page = await context.newPage()
  const consoleLog = logs ?? []
  page.on('console', (m) => { if (m.type() !== 'debug') consoleLog.push(`[${m.type()}] ${m.text().slice(0, 600)}`) })
  page.on('pageerror', (e) => consoleLog.push(`[pageerror] ${e.message}\n${(e.stack || '').slice(0, 800)}`))
  const cdp = await context.newCDPSession(page)
  await cdp.send('Performance.enable')
  return { browser, context, page, cdp, consoleLog }
}

async function metrics(cdp) {
  const { metrics } = await cdp.send('Performance.getMetrics')
  const o = {}
  for (const m of metrics) o[m.name] = m.value
  return o
}

async function heap(cdp) {
  await cdp.send('HeapProfiler.collectGarbage')
  await cdp.send('HeapProfiler.collectGarbage')
  const h = await cdp.send('Runtime.getHeapUsage')
  return h.usedSize
}

// rAF を 2 回待つ(描画が終わったとみなす)
async function settle(page, frames = 2) {
  await page.evaluate((n) => new Promise((r) => { let i = 0; const f = () => (++i >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f) }), frames)
}

module.exports = { open, metrics, heap, settle }

// 列見出しにポインタを乗せてから ⋮ を押す
async function openColumnMenu(page, key) {
  const header = page.locator(`[role=columnheader][data-ssg-col-key="${key}"]`).first()
  const hb = await header.boundingBox()
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2)
  await page.waitForTimeout(150)
  const btn = header.locator('button[aria-label$="の列メニュー"]')
  const bb = await btn.boundingBox()
  await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2)
  await page.locator('.ssg-menu-panel').first().waitFor()
}
async function clickMenuItem(page, re) {
  const item = page.locator('.ssg-menu-panel .ssg-menu-item').filter({ hasText: re }).first()
  const b = await item.boundingBox()
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
}
module.exports.openColumnMenu = openColumnMenu
module.exports.clickMenuItem = clickMenuItem
