import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium, devices } = require('playwright')
export { devices }
export const BASE = process.env.BASE ?? 'http://localhost:7231/'
export const SHOTS = '/tmp/dog2100/CA3/shots/'
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const launch = () => chromium.launch({ args: ['--no-sandbox'] })
export async function open(browser, { device = 'iPhone 13', query = '', viewport, s = 'a', wait = true, base = BASE } = {}) {
  let opts = {}
  if (device) { const { defaultBrowserType, ...dev } = devices[device]; opts = dev }
  if (viewport) opts.viewport = viewport
  const context = await browser.newContext(opts)
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
  page.on('console', (m) => { if (['error', 'warning', 'info'].includes(m.type())) errors.push(m.type() + ': ' + m.text().slice(0, 600)) })
  const q = new URLSearchParams(query); if (s !== 'a') q.set('screen', s)
  await page.goto(base + '?' + q)
  if (wait) { await page.waitForFunction((x) => window.app?.[x]?.grid()?.getRowCounts?.(), s, { timeout: 30000 }); await page.waitForTimeout(900) }
  const cdp = await context.newCDPSession(page)
  return new S(page, cdp, s, errors, context)
}
export class S {
  constructor(page, cdp, s, errors, context) { Object.assign(this, { page, cdp, s, errors, context }) }
  send(type, pts) { return this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i })) }) }
  async tap(x, y, hold = 40) { await this.send('touchStart', [{ x, y }]); await sleep(hold); await this.send('touchEnd', []); await sleep(300) }
  async tapEl(loc) { const l = typeof loc === 'string' ? this.page.locator(loc).first() : loc; await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(); if (!b) throw new Error('要素が無い ' + loc); await this.tap(b.x + b.width / 2, b.y + b.height / 2) }
  async drag(from, to, { steps = 12, stepMs = 16, holdEnd = 0, release = true } = {}) {
    await this.send('touchStart', [from])
    for (let i = 1; i <= steps; i++) { await this.send('touchMove', [{ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }]); await sleep(stepMs) }
    await sleep(holdEnd); if (release) { await this.send('touchEnd', []); await sleep(500) }
  }
  rows() { return this.page.evaluate((s) => window.app[s].rows(), this.s) }
  ev(fn, ...a) { return this.page.evaluate(({ s, src, a }) => (0, eval)('(' + src + ')')(window.app[s], ...a), { s: this.s, src: fn.toString(), a }) }
  log() { return this.page.evaluate((s) => ({ rowsChange: window.app[s].log.rowsChange, changes: [...window.app[s].log.changes], unsaved: window.app[s].changes() }), this.s) }
  shot(n) { return this.page.screenshot({ path: SHOTS + n + '.png' }) }
  card(text) { return this.page.locator('.ssg-card', { hasText: text }).first() }
  form() { return this.page.evaluate(() => { const f = document.querySelector('.ssg-card-form'); if (!f) return null; const m = f.querySelector('.ssg-card-form-main'); return { title: f.querySelector('.ssg-card-form-title')?.textContent, main: m?.textContent, mainDis: m?.disabled, prev: f.querySelector('.ssg-card-form-previous')?.textContent, text: f.innerText, label: f.getAttribute('aria-label') } }) }
  field(k) { return this.page.locator(`.ssg-card-form [data-ssg-card-field="${k}"]`).first() }
  async main() { await this.tapEl('.ssg-card-form-main'); await sleep(350) }
  async prev() { await this.tapEl('.ssg-card-form-previous'); await sleep(350) }
}
export function diff(a, b) {
  const out = []; if (a.length !== b.length) out.push(`len ${a.length}->${b.length}`)
  const m = new Map(a.map((r) => [r.id, r]))
  for (const r of b) { const o = m.get(r.id); if (!o) { out.push('new ' + r.id); continue } for (const k of new Set([...Object.keys(r), ...Object.keys(o)])) if (JSON.stringify(r[k]) !== JSON.stringify(o[k])) out.push(`${r.id}.${k}: ${JSON.stringify(o[k])}→${JSON.stringify(r[k])}`) }
  return out
}
export class R { constructor(n) { this.n = n; this.ok = 0; this.ng = 0 } check(l, c, info = '') { if (c) this.ok++; else this.ng++; console.log(c ? '  ok  ' : '  NG  ', l, info !== '' ? `(${typeof info === 'string' ? info : JSON.stringify(info)})` : '') } end(s) { if (s) console.log('  errors:', JSON.stringify([...new Set(s.errors)], null, 1)); console.log(`${this.n}: ok ${this.ok} / NG ${this.ng}`) } }