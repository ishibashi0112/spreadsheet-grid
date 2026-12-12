const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:5793/'

async function open(query = '', opts = {}) {
  const browser = opts.browser || (await chromium.launch())
  const context = await browser.newContext({ viewport: opts.viewport || { width: 1400, height: 900 }, deviceScaleFactor: opts.dsf || 1, ...(opts.context || {}) })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE })
  const page = await context.newPage()
  const logs = []
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`))
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`))
  if (opts.beforeGoto) await opts.beforeGoto(page)
  await page.goto(BASE + '?nofail=1&' + query)
  await page.waitForFunction(() => window.__grid && window.__rows && window.__rows().length > 0, null, { timeout: 60000 })
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 60000 }).catch(() => {})
  await page.waitForTimeout(400)
  return { browser, context, page, logs }
}

// 表示中のセルの中心座標(行の表示番号は aria-rowindex ではなく data 属性で探す)
async function cellBox(page, rowKey, colKey) {
  const el = page.locator(`.ssg-body-row[data-row-key="${rowKey}"] [data-ssg-col-key="${colKey}"]`).first()
  const b = await el.boundingBox()
  if (!b) throw new Error(`cell not visible ${rowKey}/${colKey}`)
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

async function ctrlClick(page, x, y, key = 'Control') {
  await page.keyboard.down(key)
  await page.mouse.click(x, y)
  await page.keyboard.up(key)
}
async function ctrlDrag(page, a, b, key = 'Control') {
  await page.keyboard.down(key)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 })
  await page.mouse.move(b.x, b.y, { steps: 4 })
  await page.mouse.up()
  await page.keyboard.up(key)
}
async function drag(page, a, b) {
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(b.x, b.y, { steps: 6 })
  await page.mouse.up()
}

async function snapshot(page) {
  return page.evaluate(() => {
    const g = window.__grid
    const ranges = g.getSelectionRanges ? g.getSelectionRanges() : [g.getSelection()].filter(Boolean)
    const sel = g.getSelection()
    const bar = document.querySelector('.ssg-bar--bottom')
    const selectedCells = [...document.querySelectorAll('[aria-selected="true"]')].map((el) => {
      const row = el.closest('[data-row-key]')
      return `${row ? row.getAttribute('data-row-key') : '?'}:${el.getAttribute('data-ssg-col-key') ?? el.getAttribute('role') + el.getAttribute('aria-colindex')}`
    })
    const overlays = [...document.querySelectorAll('[class*="ssg-selection-overlay"]')].map((el) => ({ cls: el.className, rect: (() => { const r = el.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] })() }))
    return { ranges, sel, bar: bar ? bar.textContent : null, selectedCount: selectedCells.length, selectedCells: selectedCells.slice(0, 60), overlays, active: document.activeElement && document.activeElement.className }
  })
}

async function rowHeaderBox(page, rowKey) {
  const b = await page.locator(`.ssg-body-row[data-row-key="${rowKey}"] .ssg-row-header-cell`).first().boundingBox()
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}
async function colHeaderBox(page, colKey) {
  const b = await page.locator(`[role="columnheader"][data-ssg-col-key="${colKey}"] .ssg-header-label`).first().boundingBox()
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}
// 表示中の行のキー(上から)
async function visibleRowKeys(page) {
  return page.evaluate(() => {
    const rows = [...document.querySelectorAll('.ssg-body-row[data-pane="center"]')]
    rows.sort((a, b) => a.getBoundingClientRect().y - b.getBoundingClientRect().y)
    return rows.map((r) => ({ key: r.getAttribute('data-row-key'), idx: Number(r.getAttribute('data-row-index')), y: r.getBoundingClientRect().y, cls: r.className }))
  })
}
module.exports = { rowHeaderBox, colHeaderBox, visibleRowKeys, open, cellBox, ctrlClick, ctrlDrag, drag, snapshot, BASE }
