const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:5814'
async function open(opts = {}) {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: opts.viewport || { width: 1400, height: 900 }, deviceScaleFactor: opts.dsf || 1, ...(opts.context || {}) })
  const page = await context.newPage()
  const logs = []
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`))
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`))
  if (opts.init) await page.addInitScript(opts.init)
  await page.goto(BASE + (opts.path || '/'))
  return { browser, context, page, logs }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function waitIdle(page, ms = 1200) {
  // サーバーのログが ms の間増えず、行が描かれているのを待つ
  let last = -1
  for (let i = 0; i < 60; i++) {
    const n = await page.evaluate(() => window.__serverLog?.length ?? 0)
    const loading = await page.evaluate(() => window.__grid?.current?.getRowCounts?.().loading)
    if (n === last && !loading) return
    last = n
    await sleep(ms)
  }
}
module.exports = { open, sleep, waitIdle, BASE }

// 詳細フィルターの組み立て
const AF = '.ssg-advanced-filter'
async function addCondition(page, groupIndex = null) {
  if (groupIndex === null) {
    await page.locator(`${AF} > .ssg-advanced-filter-add .ssg-advanced-filter-add-button`, { hasText: '+ 条件' }).click()
  } else {
    await page.locator(`${AF} .ssg-advanced-filter-group`).nth(groupIndex).locator('.ssg-advanced-filter-add-button', { hasText: '+ 条件' }).click()
  }
  await sleep(150)
  const rows = groupIndex === null
    ? page.locator(`${AF} > .ssg-advanced-filter-items > .ssg-advanced-filter-item > .ssg-advanced-filter-row`)
    : page.locator(`${AF} .ssg-advanced-filter-group`).nth(groupIndex).locator('.ssg-advanced-filter-row')
  return rows.last()
}
async function setRow(page, row, { column, op, value, choices, to }) {
  if (column) { await row.locator('.ssg-advanced-filter-column').selectOption(column); await sleep(100) }
  if (op) { await row.locator('.ssg-advanced-filter-operator').selectOption(op); await sleep(100) }
  if (choices) for (const c of choices) { await row.locator('.ssg-advanced-filter-choice', { hasText: new RegExp('^' + c + '$') }).click(); await sleep(60) }
  if (value !== undefined) {
    const input = row.locator('.ssg-advanced-filter-input').first()
    const type = await input.getAttribute('type')
    if (type === 'date') await input.fill(value)
    else { await input.click(); await page.keyboard.press('Control+A'); await page.keyboard.type(value, { delay: 15 }) }
  }
  if (to !== undefined) {
    const input = row.locator('.ssg-advanced-filter-input').nth(1)
    const type = await input.getAttribute('type')
    if (type === 'date') await input.fill(to)
    else { await input.click(); await page.keyboard.press('Control+A'); await page.keyboard.type(to, { delay: 15 }) }
  }
}
async function snapshot(page) {
  return page.evaluate(() => ({
    serverCalls: window.__serverLog.length,
    filtersCalls: window.__log.filters.length,
    statesCalls: window.__log.states.length,
    counts: window.__grid.current.getRowCounts(),
    advState: document.querySelector('.ssg-advanced-filter-state')?.textContent ?? null,
    chips: [...document.querySelectorAll('.ssg-filter-chip, [class*=filter-chip]')].map((e) => e.textContent).filter(Boolean),
    topSummary: [...document.querySelectorAll('.ssg-root [class*=summary], .ssg-root [class*=chip]')].map((e) => e.className + '=' + e.textContent).slice(0, 12),
    active: document.activeElement ? (document.activeElement.className || document.activeElement.tagName) + ':' + (document.activeElement.textContent || '').slice(0, 30) : null,
  }))
}
async function visibleCodes(page) {
  return page.evaluate(() => [...document.querySelectorAll('.ssg-body-row[data-pane=left][data-row-key]')].map((r) => Number(r.getAttribute('data-row-key'))))
}
module.exports.addCondition = addCondition
module.exports.setRow = setRow
module.exports.snapshot = snapshot
module.exports.visibleCodes = visibleCodes
