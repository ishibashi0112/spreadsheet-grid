// 共通の道具: ブラウザを開き、コンソールとエラーを集める
const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://127.0.0.1:5804/'

async function open(query = '', hash = '', opts = {}) {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: opts.width || 1500, height: opts.height || 900 }, deviceScaleFactor: opts.dsf || 1 })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE })
  const page = await context.newPage()
  const consoleMsgs = []
  page.on('console', (m) => consoleMsgs.push(`[${m.type()}] ${m.text()}`))
  page.on('pageerror', (e) => consoleMsgs.push(`[pageerror] ${e.message}\n${e.stack}`))
  await page.goto(BASE + (query ? '?' + query : '') + (hash ? '#' + hash : ''))
  return { browser, context, page, consoleMsgs }
}

async function waitRows(page, sel = '.ssg-body-row[data-row-index]') {
  await page.waitForFunction((s) => {
    const rows = [...document.querySelectorAll(s)]
    return rows.length > 0 && rows.some((r) => !r.querySelector('.ssg-skeleton, [data-ssg-skeleton]') && r.textContent.includes('C0'))
  }, sel, { timeout: 15000 })
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function cellLocator(page, rowIndex, colKey) {
  return page.locator(`.ssg-body-row[data-row-index="${rowIndex}"] [data-ssg-col-key="${colKey}"]`).first()
}

async function cellText(page, rowIndex, colKey) {
  return page.evaluate(({ rowIndex, colKey }) => {
    const rows = document.querySelectorAll(`.ssg-body-row[data-row-index="${rowIndex}"]`)
    for (const r of rows) {
      const c = r.querySelector(`[data-ssg-col-key="${colKey}"]`)
      if (c) return c.textContent
    }
    return null
  }, { rowIndex, colKey })
}

async function logs(page, source) {
  return page.evaluate((s) => window.__log.all().filter((e) => !s || e.source === s), source)
}

async function clearLogs(page) {
  await page.evaluate(() => window.__log.clear())
}

async function strip(page) {
  return page.evaluate(() => {
    const s = document.querySelector('.ssg-row-edit-strip')
    if (!s) return null
    const r = s.getBoundingClientRect()
    return { text: s.textContent, visible: r.height > 0 && getComputedStyle(s).visibility !== 'hidden' && getComputedStyle(s).display !== 'none', rect: { x: r.x, y: r.y, w: r.width, h: r.height } }
  })
}

async function active(page) {
  return page.evaluate(() => {
    const a = document.activeElement
    return a ? `${a.tagName.toLowerCase()}${a.className ? '.' + String(a.className).split(' ').join('.') : ''} ${a.getAttribute('aria-label') || ''} val=${a.value ?? ''}`.slice(0, 200) : null
  })
}

module.exports = { open, waitRows, sleep, cellLocator, cellText, logs, clearLogs, strip, active, BASE }
