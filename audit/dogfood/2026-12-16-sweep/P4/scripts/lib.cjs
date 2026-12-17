const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:5504/'
async function open(opts = {}) {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: opts.width || 1600, height: opts.height || 900 }, deviceScaleFactor: 1 })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE.replace(/\/$/, '') })
  const page = await context.newPage()
  const consoleMsgs = []
  page.on('console', (m) => consoleMsgs.push(`[${m.type()}] ${m.text()}`))
  page.on('pageerror', (e) => consoleMsgs.push(`[pageerror] ${e.message}\n${e.stack}`))
  await page.goto(BASE + (opts.query || ''))
  return { browser, context, page, consoleMsgs }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function waitLoaded(page, timeout = 15000) {
  // 見えている行がそろい、取り直しが終わるまで
  await page.waitForFunction(() => {
    const g = window.__grid?.current
    if (!g) return false
    const c = g.getRowCounts()
    return !c.loading && document.querySelectorAll('.ssg-body-row[data-row-key]').length > 0
  }, null, { timeout })
}
function serverLog(page) { return page.evaluate(() => window.__serverLog.map((e) => ({ ...e }))) }
async function cellBox(page, rowKey, colKey) {
  const loc = page.locator(`.ssg-body-row[data-row-key="${rowKey}"] [data-ssg-col-key="${colKey}"]`).first()
  return loc.boundingBox()
}
module.exports = { open, sleep, waitLoaded, serverLog, cellBox, BASE }
