import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium, devices } = require('playwright')
export { devices }
export const BASE = process.env.BASE ?? 'http://localhost:7111/'
export const SHOTS = '/tmp/dog210/TA1/shots/'
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export async function launch() {
  return chromium.launch({ args: ['--no-sandbox'] })
}
export async function open(browser, { device = devices['iPhone 13'], query = '', viewport, tab = 'east', contextOptions = {} } = {}) {
  const { defaultBrowserType, ...dev } = device
  const context = await browser.newContext({ ...dev, ...(viewport ? { viewport } : {}), permissions: ['clipboard-read', 'clipboard-write'], ...contextOptions })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.type() + ': ' + m.text().slice(0, 400)) })
  await page.goto(BASE + query)
  if (tab === 'west') await page.getByRole('tab', { name: '西倉庫' }).click()
  await page.waitForFunction((t) => window.app[t]?.grid()?.getRowCounts?.(), tab, { timeout: 30000 })
  await page.waitForTimeout(700)
  const cdp = await context.newCDPSession(page)
  const S = new Session(page, cdp, tab, errors, context)
  return S
}
export class Session {
  constructor(page, cdp, tab, errors, context) { Object.assign(this, { page, cdp, tab, errors, context }) ; this.points = [] }
  async send(type, points) {
    await this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i })) })
  }
  async tap(x, y, hold = 40) { await this.send('touchStart', [{ x, y }]); await sleep(hold); await this.send('touchEnd', []); await sleep(120) }
  async doubleTap(x, y) {
    await this.send('touchStart', [{ x, y }]); await sleep(30); await this.send('touchEnd', []); await sleep(70)
    await this.send('touchStart', [{ x, y }]); await sleep(30); await this.send('touchEnd', []); await sleep(250)
  }
  async longPress(x, y, ms = 650) { await this.send('touchStart', [{ x, y }]); await sleep(ms); await this.send('touchEnd', []); await sleep(300) }
  // from → to。wait: 押さえてから動かすまで
  async drag(from, to, { wait = 0, steps = 12, stepMs = 16, holdEnd = 60, release = true } = {}) {
    await this.send('touchStart', [from]); if (wait) await sleep(wait)
    for (let i = 1; i <= steps; i++) { await this.send('touchMove', [{ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }]); await sleep(stepMs) }
    await sleep(holdEnd)
    if (release) { await this.send('touchEnd', []); await sleep(250) }
  }
  // 行のキー × 列のキーのセルの見えている所
  async cell(rowKey, colKey) {
    const r = await this.page.evaluate(([t, rk, ck]) => {
      const scope = t === 'extra' ? document.querySelector('.mantine-Modal-content') : [...document.querySelectorAll('.screen')].at(-1)
      const g = t === 'extra' ? window.extra.grid : window.app[t].grid()
      const vi = g.getViewRowIndex(rk); const ci = g.getColIndex(ck)
      const el = scope.querySelector(`.ssg-body-cell[data-row-index="${vi}"][data-col-index="${ci}"]`) ?? [...scope.querySelectorAll('.ssg-body-row')].filter((e) => e.getAttribute('data-row-key') === String(rk)).flatMap((e) => [...e.querySelectorAll('.ssg-body-cell')]).find((c) => c.getAttribute('data-ssg-col-key') === ck)
      if (!el) return null
      const b = el.getBoundingClientRect()
      return { x: b.x + b.width / 2, y: b.y + b.height / 2, left: b.left, right: b.right, top: b.top, bottom: b.bottom, w: b.width, h: b.height, text: el.textContent }
    }, [this.tab, rowKey, colKey])
    return r
  }
  rows() { return this.page.evaluate((t) => (t === 'extra' ? window.extra.rows : window.app[t].rows()), this.tab) }
  selection() { return this.page.evaluate((t) => { const g = t === 'extra' ? window.extra.grid : window.app[t].grid(); return JSON.stringify(g.getSelection()?.range ?? g.getSelection()) }, this.tab) }
  async rect(sel) { return this.page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: b.x + b.width / 2, y: b.y + b.height / 2, left: b.left, right: b.right, top: b.top, bottom: b.bottom, w: b.width, h: b.height, display: cs.display, visibility: cs.visibility, opacity: cs.opacity } }, sel) }
  shot(name) { return this.page.screenshot({ path: SHOTS + name + '.png' }) }
  scroll() { return this.page.evaluate((t) => { const g = t === 'extra' ? window.extra.grid : window.app[t].grid(); return g.getScrollPosition() }, this.tab) }
}
export function diffRows(a, b) {
  const out = []
  if (a.length !== b.length) out.push(`len ${a.length} -> ${b.length}`)
  const byId = new Map(a.map((r) => [r.id, r]))
  for (const r of b) { const o = byId.get(r.id); if (!o) { out.push(`new ${r.id}`); continue } for (const k of Object.keys(r)) if (r[k] !== o[k]) out.push(`${r.id}.${k}: ${JSON.stringify(o[k])}→${JSON.stringify(r[k])}`) }
  return out
}
export class Report {
  constructor(name) { this.name = name; this.ok = 0; this.ng = 0 }
  check(label, cond, info = '') { if (cond) { this.ok++; console.log('  ok  ', label, info ? `(${info})` : '') } else { this.ng++; console.log('  NG  ', label, info ? `(${info})` : '') } }
  end() { console.log(`${this.name}: ok ${this.ok} / NG ${this.ng}`) }
}
// セルを見える所へ(画面の外なら API で寄せる)
Session.prototype.show = async function (rowKey, colKey) {
  await this.page.evaluate(([t, rk, ck]) => { const g = t === 'extra' ? window.extra.grid : window.app[t].grid(); g.scrollToCell(g.getViewRowIndex(rk), g.getColIndex(ck)) }, [this.tab, rowKey, colKey])
  await sleep(250)
  return this.cell(rowKey, colKey)
}
Session.prototype.clip = function () { return this.page.evaluate(() => navigator.clipboard.readText()) }
Session.prototype.setClip = function (t) { return this.page.evaluate((x) => navigator.clipboard.writeText(x), t) }
Session.prototype.handles = function () { return this.page.evaluate(() => [...document.querySelectorAll('.ssg-touch-handle, [class*="ssg-touch-handle"], [class*="ssg-touch-fill"]')].map((e) => { const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { cls: e.className, x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height, vis: cs.visibility, disp: cs.display, op: cs.opacity } })) }
Session.prototype.bar = function () { return this.page.evaluate(() => { const e = document.querySelector('.ssg-touch-bar'); if (!e) return null; const b = e.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, items: [...e.querySelectorAll('button')].map((x) => { const r = x.getBoundingClientRect(); return { t: x.textContent || x.getAttribute('aria-label'), x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, dis: x.disabled } }) } }) }
Session.prototype.sheet = function () { return this.page.evaluate(() => { const e = document.querySelector('.ssg-touch-sheet'); if (!e) return null; const b = e.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, text: e.innerText, items: [...e.querySelectorAll('button')].map((x) => { const r = x.getBoundingClientRect(); return { t: (x.textContent || x.getAttribute('aria-label') || '').trim(), x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, dis: x.disabled || x.getAttribute('aria-disabled') === 'true' } }) } }) }
Session.prototype.pressBar = async function (label) { const b = await this.bar(); const i = b?.items.find((x) => x.t.includes(label)); if (!i) throw new Error('バーに無い: ' + label + ' ' + JSON.stringify(b?.items.map((x) => x.t))); await this.tap(i.x, i.y); await sleep(250) }
Session.prototype.pressSheet = async function (label) { const el = this.page.locator('.ssg-touch-sheet button', { hasText: label }).first(); await el.scrollIntoViewIfNeeded(); const r = await el.boundingBox(); await this.tap(r.x + r.width / 2, r.y + r.height / 2); await sleep(300) }
