const { chromium } = require('playwright')

const URL = process.env.URL || 'http://localhost:5791/'

async function open({ scheme, viewport = { width: 1400, height: 800 }, scale = 1, url } = {}) {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport, deviceScaleFactor: scale })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new globalThis.URL(url || URL).origin })
  const page = await context.newPage()
  const logs = []
  page.on('console', (m) => {
    if (m.type() === 'debug' || m.text().includes('React DevTools')) return
    logs.push(`[${m.type()}] ${m.text()}`)
  })
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`))
  await page.goto((url || URL) + (scheme ? `?scheme=${scheme}` : ''))
  await page.waitForSelector('.ssg-root .ssg-body-cell')
  await page.waitForTimeout(600)
  return { browser, context, page, logs }
}

async function hitPoint(page, rowKey, colKey, root) {
  return page.evaluate(({ rowKey, colKey, root }) => {
    const scope = root ? document.querySelector(root) : document
    const cells = [...scope.querySelectorAll(`[data-row-key="${rowKey}"] [data-ssg-col-key="${colKey}"]`)]
    for (const cell of cells) {
      const r = cell.getBoundingClientRect()
      for (const [fx, fy] of [[0.5, 0.5], [0.3, 0.5], [0.7, 0.5], [0.15, 0.5], [0.85, 0.5]]) {
        const x = r.left + r.width * fx, y = r.top + r.height * fy
        const hit = document.elementFromPoint(x, y)
        if (hit && (hit === cell || cell.contains(hit))) return { x, y }
      }
    }
    return null
  }, { rowKey, colKey, root })
}

async function cellCenter(page, rowKey, colKey, root = '') {
  let p = await hitPoint(page, rowKey, colKey, root)
  if (!p && !root) {
    // 見えていなければハンドルでスクロールしてから
    await page.evaluate(({ rowKey, colKey }) => { const g = window.__app.grid(); g.scrollToCell(g.getViewRowIndex(rowKey), g.getColIndex(colKey)) }, { rowKey, colKey })
    await page.waitForTimeout(250)
    p = await hitPoint(page, rowKey, colKey, root)
  }
  if (!p) throw new Error(`cell not hittable ${rowKey}/${colKey}`)
  return p
}

async function click(page, rowKey, colKey, mods = [], root = '') {
  const p = await cellCenter(page, rowKey, colKey, root)
  for (const m of mods) await page.keyboard.down(m)
  await page.mouse.click(p.x, p.y)
  for (const m of [...mods].reverse()) await page.keyboard.up(m)
  await page.waitForTimeout(80)
}

async function drag(page, from, to, mods = [], root = '') {
  const a = await cellCenter(page, from[0], from[1], root)
  const b = await cellCenter(page, to[0], to[1], root)
  for (const m of mods) await page.keyboard.down(m)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 })
  await page.mouse.move(b.x, b.y, { steps: 4 })
  await page.mouse.up()
  for (const m of [...mods].reverse()) await page.keyboard.up(m)
  await page.waitForTimeout(80)
}

async function rowHeader(page, rowKey) {
  const box = await page.locator(`[data-row-key="${rowKey}"] .ssg-row-header-cell`).first().boundingBox()
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function colHeader(page, colKey) {
  const loc = page.locator(`[role="columnheader"][data-ssg-col-key="${colKey}"], [role="columnheader"][data-col-key="${colKey}"]`).first()
  let box = await loc.boundingBox()
  if (!box) {
    // 見出しの文字で探す
    throw new Error('no header ' + colKey)
  }
  return { x: box.x + 20, y: box.y + box.height / 2 }
}

async function clickAt(page, p, mods = []) {
  for (const m of mods) await page.keyboard.down(m)
  await page.mouse.click(p.x, p.y)
  for (const m of [...mods].reverse()) await page.keyboard.up(m)
  await page.waitForTimeout(80)
}

// 画面の状態をまとめて読む
async function snapshot(page, { gridSel = '.ssg-root', handle = 'grid' } = {}) {
  return page.evaluate(({ gridSel, handle }) => {
    const root = document.querySelectorAll(gridSel)[handle === 'grid' ? 0 : document.querySelectorAll(gridSel).length - 1]
    const g = window.__app[handle]()
    const selected = [...root.querySelectorAll('[role="gridcell"][aria-selected="true"]')].map((c) => `${c.closest('[data-row-key]')?.getAttribute('data-row-key')}:${c.getAttribute('data-ssg-col-key')}`)
    const bar = [...root.querySelectorAll('.ssg-bar--bottom .ssg-bar-chip')].map((c) => c.textContent)
    const overlays = [...root.querySelectorAll('[class*="ssg-selection-overlay"]')].map((o) => ({ cls: o.className, w: Math.round(o.getBoundingClientRect().width), h: Math.round(o.getBoundingClientRect().height) }))
    return {
      ranges: g.getSelectionRanges ? g.getSelectionRanges() : [g.getSelection()].filter(Boolean),
      selection: g.getSelection(),
      active: g.getActiveCell ? g.getActiveCell() : undefined,
      selectedCount: selected.length,
      selected: selected.slice(0, 40),
      bar,
      overlays,
    }
  }, { gridSel, handle })
}

function fmtRange(r) {
  if (!r) return 'null'
  if (r.type === 'cell') return `cell(${r.range.start.row},${r.range.start.col})-(${r.range.end.row},${r.range.end.col})`
  if (r.type === 'row') return `row(${r.startRow}-${r.endRow})`
  return `col(${r.startCol}-${r.endCol})`
}

module.exports = { open, cellCenter, click, drag, rowHeader, colHeader, clickAt, snapshot, fmtRange }
