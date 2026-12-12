const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://127.0.0.1:5794'

async function open(query = '', opts = {}) {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: opts.viewport || { width: 1500, height: 900 }, deviceScaleFactor: opts.dsf || 1 })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE })
  const page = await context.newPage()
  const logs = []
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`))
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`))
  await page.goto(`${BASE}/${query}`)
  await page.waitForSelector('[role="grid"]')
  return { browser, context, page, logs }
}

// 表示の行(0 始まり、aria-rowindex は 1 始まりで見出しを含む)と列キーでセルを探す
async function cellBox(page, rowIndex, colKey) {
  const loc = page.locator(`[role="row"][data-row-index="${rowIndex}"] [role="gridcell"][data-ssg-col-key="${colKey}"]`).first()
  return loc.boundingBox()
}
async function center(page, rowIndex, colKey) {
  const b = await cellBox(page, rowIndex, colKey)
  if (!b) throw new Error(`cell not found r${rowIndex} ${colKey}`)
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}
async function click(page, rowIndex, colKey, mod) {
  const c = await center(page, rowIndex, colKey)
  if (mod) await page.keyboard.down(mod)
  await page.mouse.click(c.x, c.y)
  if (mod) await page.keyboard.up(mod)
}
async function drag(page, r1, c1, r2, c2, mod) {
  const a = await center(page, r1, c1)
  const b = await center(page, r2, c2)
  if (mod) await page.keyboard.down(mod)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 })
  await page.mouse.move(b.x, b.y, { steps: 4 })
  await page.mouse.up()
  if (mod) await page.keyboard.up(mod)
}
const ranges = (page) => page.evaluate(() => window.__mr4.grid.current.getSelectionRanges())
const bottomBar = (page) => page.evaluate(() => document.querySelector('.ssg-bar--bottom')?.textContent ?? '')
const ariaSelected = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[role="gridcell"][aria-selected="true"]')].map((el) => `${el.closest("[role=row]").getAttribute("data-row-index")}:${el.getAttribute("data-ssg-col-key")}`),
  )
const log = (page) => page.evaluate(() => window.__mr4.log.map((e) => ({ kind: e.kind, data: e.data })))
const clearLog = (page) => page.evaluate(() => { window.__mr4.log.length = 0 })
module.exports = { open, cellBox, center, click, drag, ranges, bottomBar, ariaSelected, log, clearLog, BASE }
async function headerClick(page, key, mod) {
  const b = await page.locator(`[role="columnheader"][data-ssg-col-key="${key}"]`).first().boundingBox()
  if (mod) await page.keyboard.down(mod)
  await page.mouse.click(b.x + 20, b.y + b.height / 2)
  if (mod) await page.keyboard.up(mod)
}
async function rowHeaderClick(page, rowIndex, mod) {
  const b = await page.locator(`[role="row"][data-row-index="${rowIndex}"] [role="rowheader"]`).first().boundingBox()
  if (mod) await page.keyboard.down(mod)
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
  if (mod) await page.keyboard.up(mod)
}
const cellText = (page, r, k) => page.locator(`[role="row"][data-row-index="${r}"] [data-ssg-col-key="${k}"]`).first().innerText()
const noise = (logs) => logs.filter((l) => !l.includes('[vite]') && !l.includes('DevTools'))
Object.assign(module.exports, { headerClick, rowHeaderClick, cellText, noise })
// 画面の枠(.ssg-selection-overlay)の矩形と、範囲のセルの矩形を照らし合わせる
async function overlayReport(page) {
  return page.evaluate(() => {
    const ovs = [...document.querySelectorAll('.ssg-selection-overlay')].map((e) => {
      const r = e.getBoundingClientRect()
      return { extra: e.classList.contains('ssg-selection-overlay--extra'), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), pane: e.closest('[data-pane]')?.getAttribute('data-pane') ?? e.parentElement?.className }
    })
    return ovs
  })
}
Object.assign(module.exports, { overlayReport })
