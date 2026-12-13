// 共通の道具
const { chromium } = require('playwright')

async function open(url, opts = {}) {
  const browser = await chromium.launch(opts.scrollbars === false ? {} : { ignoreDefaultArgs: ['--hide-scrollbars'] })
  const context = await browser.newContext({
    viewport: opts.viewport ?? { width: 1400, height: 900 },
    deviceScaleFactor: opts.dsf ?? 1,
    ...(opts.context ?? {}),
  })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(url).origin })
  const page = await context.newPage()
  const consoleMsgs = []
  page.on('console', (m) => consoleMsgs.push(`[${m.type()}] ${m.text()}`))
  page.on('pageerror', (e) => consoleMsgs.push(`[pageerror] ${e.message}\n${e.stack}`))
  await page.goto(url)
  await page.waitForSelector('.ssg-body-row[data-row-index]', { timeout: 20000 })
  await page.waitForTimeout(300)
  return { browser, context, page, consoleMsgs }
}

// 見えている行の矩形(左のペイン = 行番号の列があるペイン と中央のペイン)
async function rowRects(page) {
  return page.evaluate(() => {
    const root = document.querySelector('.ssg-root')
    const out = []
    for (const el of root.querySelectorAll('.ssg-body-row[data-row-index]')) {
      const r = el.getBoundingClientRect()
      const pane = el.closest('[data-pane]')?.getAttribute('data-pane') ?? '?'
      out.push({
        idx: Number(el.getAttribute('data-row-index')),
        key: el.getAttribute('data-row-key'),
        aria: el.getAttribute('aria-rowindex'),
        pane,
        top: Math.round(r.top * 100) / 100,
        bottom: Math.round(r.bottom * 100) / 100,
        h: Math.round(r.height * 100) / 100,
        cls: el.className,
      })
    }
    return out
  })
}

// 見えている範囲のペインごとの行を確かめる(隙間・重なり・高さ)
function checkRows(rects, expectHeight, viewport) {
  const problems = []
  const byPane = {}
  for (const r of rects) (byPane[r.pane] ??= []).push(r)
  for (const [pane, rows] of Object.entries(byPane)) {
    rows.sort((a, b) => a.top - b.top)
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i]
      if (expectHeight) {
        const e = expectHeight(r)
        if (e != null && Math.abs(r.h - e) > 0.6) problems.push(`${pane} row ${r.idx} key=${r.key} h=${r.h} expected=${e}`)
      }
      if (i > 0) {
        const p = rows[i - 1]
        const gap = r.top - p.bottom
        if (Math.abs(gap) > 0.6) problems.push(`${pane} gap ${gap.toFixed(2)} between ${p.idx} and ${r.idx}`)
        if (r.idx !== p.idx + 1) problems.push(`${pane} index jump ${p.idx} -> ${r.idx}`)
      }
    }
  }
  return problems
}

async function activeInfo(page) {
  return page.evaluate(() => {
    const a = document.activeElement
    return a ? `${a.tagName}.${a.className || ''}${a.getAttribute('data-ssg-row-edit-button') ? '[btn=' + a.getAttribute('data-ssg-row-edit-button') + ']' : ''}${a.value !== undefined ? ' value=' + JSON.stringify(a.value) : ''}` : null
  })
}

async function stripInfo(page) {
  return page.evaluate(() => {
    const s = document.querySelector('[data-ssg-row-edit-strip]')
    if (!s) return null
    const r = s.getBoundingClientRect()
    const cs = getComputedStyle(s)
    return { text: s.textContent, top: r.top, bottom: r.bottom, left: r.left, right: r.right, display: cs.display, visibility: cs.visibility, hidden: s.hidden, role: s.getAttribute('role'), label: s.getAttribute('aria-label') }
  })
}

async function cellText(page, rowKey, colKey) {
  return page.evaluate(([rk, ck]) => {
    const row = [...document.querySelectorAll(`.ssg-body-row[data-row-key="${rk}"]`)]
    for (const r of row) {
      const c = r.querySelector(`[data-ssg-col-key="${ck}"]`)
      if (c) return c.textContent
    }
    return null
  }, [rowKey, colKey])
}

async function cellBox(page, rowKey, colKey) {
  return page.evaluate(([rk, ck]) => {
    for (const r of document.querySelectorAll(`.ssg-body-row[data-row-key="${rk}"]`)) {
      const c = r.querySelector(`[data-ssg-col-key="${ck}"]`)
      if (c) {
        const b = c.getBoundingClientRect()
        return { x: b.left + b.width / 2, y: b.top + b.height / 2, left: b.left, top: b.top, w: b.width, h: b.height }
      }
    }
    return null
  }, [rowKey, colKey])
}

module.exports = { open, rowRects, checkRows, activeInfo, stripInfo, cellText, cellBox }

// ページの中の道具を入れる(rows のスナップショットと差分)
async function installHelpers(page) {
  await page.evaluate(() => {
    window.__snap = () => { window.__base = window.__rh5.rows().map((r) => ({ ...r })) }
    window.__diff = () => {
      const base = window.__base
      const now = window.__rh5.rows()
      const out = []
      if (base.length !== now.length) out.push({ lengthFrom: base.length, lengthTo: now.length })
      const byId = new Map(base.map((r) => [r.id, r]))
      for (const r of now) {
        const b = byId.get(r.id)
        if (!b) { out.push({ added: r.id }); continue }
        for (const k of Object.keys(r)) if (r[k] !== b[k]) out.push({ id: r.id, k, from: b[k], to: r[k] })
      }
      return out
    }
    window.__ev = () => window.__rh5.events.map((e) => e.type === 'rowsChange' ? { type: e.type, len: e.next.length } : e.type === 'start' ? { type: e.type, rowKey: e.rowKey, rowIndex: e.rowIndex } : { type: e.type, rowKey: e.params.rowKey, rowIndex: e.params.rowIndex, reason: e.params.reason, changed: e.params.changed, row: e.params.row })
    window.__evCount = () => window.__rh5.events.length
  })
}
async function events(page, from = 0) {
  return page.evaluate((f) => window.__ev().slice(f), from)
}
module.exports.installHelpers = installHelpers
module.exports.events = events

// 開いているエディタの列(エディタの矩形の真ん中にあるセルの列)
async function editingCol(page) {
  return page.evaluate(() => {
    const a = document.activeElement
    if (a?.getAttribute('data-ssg-row-edit-button')) return a.getAttribute('data-ssg-row-edit-button')
    const ed = document.querySelector('.ssg-cell-editor')
    if (!ed) return a ? a.tagName : null
    const r = ed.getBoundingClientRect()
    const els = document.elementsFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 12))
    const cell = els.find((e) => e.classList?.contains('ssg-body-cell') && e.hasAttribute('data-ssg-col-key'))
    const row = cell?.closest('.ssg-body-row')
    return cell ? `${row?.getAttribute('data-row-key')}:${cell.getAttribute('data-ssg-col-key')}` : 'editor?'
  })
}
module.exports.editingCol = editingCol
