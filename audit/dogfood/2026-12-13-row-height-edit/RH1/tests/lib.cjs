// 共通の道具
const { chromium } = require('playwright')

const BASE = process.env.BASE || 'http://localhost:5801'

async function open(opts = {}) {
  const browser = await chromium.launch()
  const context = await browser.newContext({
    viewport: opts.viewport || { width: 1440, height: 900 },
    deviceScaleFactor: opts.dpr || 1,
    locale: 'ja-JP',
    ...(opts.context || {}),
  })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE })
  const page = await context.newPage()
  const consoleMsgs = []
  page.on('console', (m) => consoleMsgs.push({ type: m.type(), text: m.text() }))
  page.on('pageerror', (e) => consoleMsgs.push({ type: 'pageerror', text: String(e && e.stack || e) }))
  await page.goto(BASE + (opts.path || '/'), { waitUntil: 'networkidle' })
  await page.waitForSelector('.ssg-body-row[data-row-index]')
  await page.waitForTimeout(300)
  return { browser, context, page, consoleMsgs }
}

// 行番号(ビュー)の行の中の列のセル。中央ペイン or 固定ペインにある
async function cellBox(page, rowIndex, colKey) {
  return page.evaluate(({ rowIndex, colKey }) => {
    const cells = [...document.querySelectorAll(`.ssg-body-row[data-row-index="${rowIndex}"] [data-ssg-col-key="${colKey}"]`)]
    const c = cells[0]
    if (!c) return null
    const r = c.getBoundingClientRect()
    return { x: r.x, y: r.y, w: r.width, h: r.height, text: c.textContent }
  }, { rowIndex, colKey })
}

async function cellText(page, rowIndex, colKey) {
  const b = await cellBox(page, rowIndex, colKey)
  return b && b.text
}

async function dblclickCell(page, rowIndex, colKey) {
  const b = await cellBox(page, rowIndex, colKey)
  if (!b) throw new Error(`no cell ${rowIndex} ${colKey}`)
  await page.mouse.dblclick(b.x + b.w / 2, b.y + b.h / 2)
}
async function clickCell(page, rowIndex, colKey, mods) {
  const b = await cellBox(page, rowIndex, colKey)
  if (!b) throw new Error(`no cell ${rowIndex} ${colKey}`)
  await page.mouse.click(b.x + b.w / 2, b.y + b.h / 2, mods ? { modifiers: mods } : undefined)
}

async function getLog(page, since = 0) {
  return page.evaluate((since) => window.__log.slice(since), since)
}
async function logLen(page) { return page.evaluate(() => window.__log.length) }
async function rowById(page, id) {
  return page.evaluate((id) => window.__rows().find((r) => r.id === id), id)
}

async function stripInfo(page) {
  return page.evaluate(() => {
    const s = document.querySelector('[data-ssg-row-edit-strip]')
    if (!s) return null
    const r = s.getBoundingClientRect()
    const cs = getComputedStyle(s)
    return { x: r.x, y: r.y, w: r.width, h: r.height, text: s.textContent, visible: cs.visibility !== 'hidden' && cs.display !== 'none' && r.height > 0, hidden: s.hidden, role: s.getAttribute('role'), label: s.getAttribute('aria-label') }
  })
}

async function active(page) {
  return page.evaluate(() => {
    const a = document.activeElement
    if (!a) return null
    return { tag: a.tagName, cls: a.className && String(a.className).slice(0, 80), value: a.value, type: a.type, testid: a.getAttribute('data-testid'), btn: a.getAttribute('data-ssg-row-edit-button'), text: (a.textContent || '').slice(0, 40) }
  })
}

async function editorValue(page) {
  return page.evaluate(() => {
    const e = document.querySelector('.ssg-cell-editor input, .ssg-cell-editor textarea')
    return e ? e.value : null
  })
}

async function rowRect(page, rowIndex) {
  return page.evaluate((rowIndex) => {
    const rows = [...document.querySelectorAll(`.ssg-body-row[data-row-index="${rowIndex}"]`)]
    return rows.map((r) => { const b = r.getBoundingClientRect(); return { y: b.y, h: b.height, pane: r.closest('[data-pane]')?.getAttribute('data-pane') } })
  }, rowIndex)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

module.exports = { open, cellBox, cellText, dblclickCell, clickCell, getLog, logLen, rowById, stripInfo, active, editorValue, rowRect, sleep, BASE }
