// 記録の共通部品
const fs = require('fs')

async function frames(page, n = 2) {
  await page.evaluate(
    (n) => new Promise((resolve) => {
      let i = 0
      const tick = () => (++i >= n ? resolve() : requestAnimationFrame(tick))
      requestAnimationFrame(tick)
    }),
    n,
  )
}
async function settle(page, ms = 120) {
  await frames(page, 2)
  await page.waitForTimeout(ms)
  await frames(page, 2)
}

function cellSel(row, key) {
  return `.ssg-body-row[data-row-index="${row}"] .ssg-body-cell[data-ssg-col-key="${key}"]`
}
async function cellBox(page, row, key) {
  const loc = page.locator(cellSel(row, key)).first()
  const box = await loc.boundingBox()
  if (!box) throw new Error(`cell not found ${row} ${key}`)
  return box
}
async function clickCell(page, row, key, opts = {}) {
  const b = await cellBox(page, row, key)
  const { modifiers = [], ...rest } = opts
  for (const m of modifiers) await page.keyboard.down(m)
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2, rest)
  for (const m of modifiers.slice().reverse()) await page.keyboard.up(m)
}
async function dblCell(page, row, key) {
  const b = await cellBox(page, row, key)
  await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2)
}

// 画面の状態を読む
async function snapshot(page, opts = {}) {
  return page.evaluate((opts) => {
    const idMap = new Map()
    const normId = (v) => {
      return v
        .split(/\s+/)
        .map((one) => {
          if (!idMap.has(one)) idMap.set(one, `ID${idMap.size}`)
          return idMap.get(one)
        })
        .join(' ')
    }
    const normalize = (el) => {
      const clone = el.cloneNode(true)
      const all = [clone, ...clone.querySelectorAll('*')]
      for (const n of all) {
        if (n.attributes && n.attributes.length > 1) {
          const attrs = [...n.attributes].map((a) => [a.name, a.value]).sort((x, y) => (x[0] < y[0] ? -1 : 1))
          for (const [name] of attrs) n.removeAttribute(name)
          for (const [name, value] of attrs) n.setAttribute(name, value)
        }
        for (const attr of ['id', 'aria-controls', 'aria-labelledby', 'aria-describedby', 'aria-activedescendant', 'for', 'aria-owns']) {
          const v = n.getAttribute && n.getAttribute(attr)
          if (v) n.setAttribute(attr, normId(v))
        }
      }
      return clone.outerHTML
    }
    const root = document.querySelector('.ssg-root')
    const html = opts.html === false ? '' : normalize(root)
    const portals = [...document.body.children]
      .filter((el) => el.id !== 'root' && el.tagName !== 'SCRIPT')
      .map((el) => normalize(el))
    const sc = document.querySelector('.ssg-scroll-container')
    const rowRects = [...document.querySelectorAll('[data-pane="center"].ssg-body-row')]
      .map((r) => {
        const b = r.getBoundingClientRect()
        return {
          idx: r.getAttribute('data-row-index'),
          aria: r.getAttribute('aria-rowindex'),
          key: r.getAttribute('data-row-key'),
          top: Math.round(b.top * 10) / 10,
          h: Math.round(b.height * 10) / 10,
          cls: r.className,
        }
      })
      .sort((a, b) => a.top - b.top)
    const ae = document.activeElement
    const active = ae
      ? {
          tag: ae.tagName,
          cls: typeof ae.className === 'string' ? ae.className : '',
          role: ae.getAttribute('role'),
          label: ae.getAttribute('aria-label'),
          value: 'value' in ae ? ae.value : undefined,
          cellKey: ae.closest('.ssg-body-cell')?.getAttribute('data-ssg-col-key') ?? null,
          rowIdx: ae.closest('.ssg-body-row')?.getAttribute('data-row-index') ?? null,
        }
      : null
    const activeCell = document.querySelector('.ssg-active-cell, [class*="active-cell"]')
    const log = window.__log.splice(0)
    // rows の違い(最初の行と比べる)
    const init = window.__initialRows
    const now = window.__rows()
    const byId = new Map(init.map((r) => [r.id, r]))
    const changed = []
    const nowIds = new Set()
    for (let i = 0; i < now.length; i++) {
      const r = now[i]
      nowIds.add(r.id)
      const b = byId.get(r.id)
      if (!b) { changed.push({ i, id: r.id, added: r }); continue }
      if (b === r) continue
      const f = {}
      for (const k of Object.keys(r)) if (r[k] !== b[k]) f[k] = [b[k], r[k]]
      changed.push({ i, id: r.id, f })
    }
    let removed = 0
    if (init.length + changed.filter((c) => c.added).length !== now.length) {
      removed = init.filter((r) => !nowIds.has(r.id)).map((r) => r.id).slice(0, 50)
    }
    const orderSame = now.length === init.length && now.every((r, i) => r.id === init[i].id)
    return {
      html,
      portals,
      scroll: sc ? { top: sc.scrollTop, left: sc.scrollLeft, sh: sc.scrollHeight, ch: sc.clientHeight } : null,
      rowRects,
      active,
      log,
      rows: { length: now.length, orderSame, changed: changed.slice(0, 100), removed },
      bodyText: document.querySelector('.ssg-root')?.innerText.length,
    }
  }, opts)
}

class Recorder {
  constructor(page, name, outDir) {
    this.page = page
    this.name = name
    this.outDir = outDir
    this.steps = []
    this.console = []
    page.on('console', (m) => {
      const t = m.text()
      if (/vite|React DevTools/.test(t)) return
      this.console.push({ step: this.steps.length, type: m.type(), text: t })
    })
    page.on('pageerror', (e) => this.console.push({ step: this.steps.length, type: 'pageerror', text: e.message }))
    fs.mkdirSync(outDir, { recursive: true })
  }
  async cap(label, opts = {}) {
    await settle(this.page, opts.wait ?? 120)
    const snap = await snapshot(this.page, opts)
    if (opts.clipboard) {
      snap.clipboard = await this.page.evaluate(() => navigator.clipboard.readText()).catch((e) => `ERR ${e.message}`)
    }
    if (opts.shot) {
      const file = `${this.outDir}/${this.name}-${String(this.steps.length).padStart(3, '0')}.png`
      await this.page.screenshot({ path: file })
      snap.shot = file
    }
    snap.label = label
    this.steps.push(snap)
    return snap
  }
  save() {
    fs.writeFileSync(`${this.outDir}/${this.name}.json`, JSON.stringify({ steps: this.steps, console: this.console }, null, 1))
  }
}

module.exports = { frames, settle, cellSel, cellBox, clickCell, dblCell, snapshot, Recorder }
