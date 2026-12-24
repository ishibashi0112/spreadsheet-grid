const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://127.0.0.1:5505'
async function open(hash = 'stock', opts = {}) {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: opts.width || 1400, height: opts.height || 900 }, deviceScaleFactor: 1 })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE })
  const page = await context.newPage()
  const logs = []
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`))
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${e.stack}`))
  await page.goto(`${BASE}/#${hash}`)
  await page.locator('.ssg-root').first().waitFor()
  await page.waitForTimeout(500)
  return { browser, context, page, logs }
}
function cell(page, rowKey, colKey) {
  return page.locator(`.ssg-body-row[data-row-key="${rowKey}"] [data-ssg-col-key="${colKey}"]`).first()
}
async function p5(page, expr) {
  return page.evaluate(expr)
}
function dumpLogs(logs, filter) {
  const out = filter ? logs.filter(filter) : logs
  return out.join('\n')
}
module.exports = { open, cell, p5, dumpLogs, BASE }
