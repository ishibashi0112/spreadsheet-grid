const { chromium } = require('playwright')
const fs = require('fs')

async function openApp(url, opts = {}) {
  const browser = opts.browser ?? (await chromium.launch())
  const context = await browser.newContext({
    viewport: opts.viewport ?? { width: 1280, height: 800 },
    deviceScaleFactor: opts.dsf ?? 1,
    ...(opts.context ?? {}),
  })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(url).origin })
  const page = await context.newPage()
  const logs = []
  page.on('console', (m) => {
    const t = m.text()
    if (t.startsWith('[vite]')) return
    logs.push(`[${m.type()}] ${t}`)
  })
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`))
  await page.goto(url)
  await page.waitForFunction(() => document.querySelectorAll('[role="gridcell"]').length > 20 && !document.querySelector('.ssg-root--loading'), null, { timeout: 20000 })
  await page.waitForTimeout(400)
  return { browser, context, page, logs }
}

// 行キーと列キーのセルの中心
async function cell(page, rowKey, colKey, root = '') {
  const loc = page.locator(`${root} [role="row"][data-row-key="${rowKey}"] [data-ssg-col-key="${colKey}"]`).first()
  const b = await loc.boundingBox()
  if (!b) throw new Error(`no cell ${rowKey}/${colKey}`)
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, box: b }
}
async function header(page, colKey, root = '') {
  const b = await page.locator(`${root} [role="columnheader"][data-ssg-col-key="${colKey}"] .ssg-header-label`).first().boundingBox()
  if (!b) throw new Error(`no header ${colKey}`)
  return { x: b.x + Math.min(b.width / 2, 20), y: b.y + b.height / 2 }
}
async function rowHeader(page, rowKey, root = '') {
  const b = await page.locator(`${root} [role="row"][data-row-key="${rowKey}"] [role="rowheader"]`).first().boundingBox()
  if (!b) throw new Error(`no rowheader ${rowKey}`)
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}
async function withKey(page, key, fn) {
  if (!key) return fn()
  await page.keyboard.down(key)
  try { await fn() } finally { await page.keyboard.up(key) }
}
async function click(page, p, key) {
  await withKey(page, key, () => page.mouse.click(p.x, p.y))
  await page.waitForTimeout(80)
}
async function drag(page, a, b, key) {
  await withKey(page, key, async () => {
    await page.mouse.move(a.x, a.y)
    await page.mouse.down()
    await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 })
    await page.mouse.move(b.x, b.y, { steps: 4 })
    await page.mouse.up()
  })
  await page.waitForTimeout(80)
}

// 照らし合わせ用の状態
async function snap(page, handleName = '__shift') {
  return page.evaluate((h) => {
    const g = window[h]
    const bar = document.querySelector('.ssg-bar--bottom')?.innerText.replace(/\s+/g, ' ').trim()
    const myBar = document.querySelector('[data-testid="my-bar"]')?.innerText.replace(/\s+/g, ' ').trim()
    const sel = [...document.querySelectorAll('[role="gridcell"][aria-selected="true"]')].map((c) => {
      const r = c.closest('[role="row"]')
      return `${r?.getAttribute('data-row-key')}/${c.getAttribute('data-ssg-col-key')}`
    })
    const overlays = [...document.querySelectorAll('.ssg-selection-overlay')].map((o) => ({
      extra: o.classList.contains('ssg-selection-overlay--extra'),
      cls: o.className,
      r: (() => { const b = o.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)] })(),
    }))
    return {
      ranges: g.getSelectionRanges ? g.getSelectionRanges() : [g.getSelection()].filter(Boolean),
      selection: g.getSelection(),
      state: g.getState().selection ?? null,
      active: document.querySelector('.ssg-body-cell--active') ? (() => { const c = document.querySelector('.ssg-body-cell--active'); return `${c.closest('[role=row]')?.getAttribute('data-row-key')}/${c.getAttribute('data-ssg-col-key')}` })() : null,
      bar, myBar, sel: [...new Set(sel)], overlays,
    }
  }, handleName)
}
function save(name, obj) { fs.writeFileSync(`/tmp/dogfood-mr/MR5/out/${name}.json`, JSON.stringify(obj, null, 1)) }
module.exports = { openApp, cell, header, rowHeader, click, drag, snap, withKey, save }
