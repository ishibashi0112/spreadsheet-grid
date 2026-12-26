import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium, devices } = require('playwright')
export { devices, chromium }
export const BASE = process.env.BASE ?? 'http://localhost:7211/'
export const SHOTS = '/tmp/dog2100/CA1/shots/'
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const launch = () => chromium.launch({ args: ['--no-sandbox'] })
export async function open(browser, { device = devices['iPhone 13'], query = '', viewport, panel = 'main', pc = false } = {}) {
  const { defaultBrowserType, ...dev } = device
  const context = await browser.newContext(pc ? { viewport: viewport ?? { width: 1280, height: 800 } } : { ...dev, ...(viewport ? { viewport } : {}) })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.type() + ': ' + m.text().slice(0, 500)) })
  await page.goto(BASE + query)
  await page.waitForFunction((t) => window.app?.[t]?.grid()?.getRowCounts?.(), panel, { timeout: 40000 })
  await page.waitForTimeout(600)
  const cdp = await context.newCDPSession(page)
  return new S(page, cdp, panel, errors, context)
}
export class S {
  constructor(page, cdp, panel, errors, context) { Object.assign(this, { page, cdp, panel, errors, context }) }
  async send(type, pts) { await this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i })) }) }
  async tapAt(x, y, hold = 40) { await this.send('touchStart', [{ x, y }]); await sleep(hold); await this.send('touchEnd', []); await sleep(150) }
  async tap(loc, hold) { const l = typeof loc === 'string' ? this.page.locator(loc).first() : loc.first(); await l.scrollIntoViewIfNeeded({ timeout: 8000 }); const b = await l.boundingBox(); if (!b) throw new Error('見えない'); await this.tapAt(b.x + b.width / 2, b.y + b.height / 2, hold) }
  async drag(from, to, { steps = 10, stepMs = 16, holdEnd = 30, release = true, wait = 0 } = {}) {
    await this.send('touchStart', [from]); if (wait) await sleep(wait)
    for (let i = 1; i <= steps; i++) { await this.send('touchMove', [{ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }]); await sleep(stepMs) }
    await sleep(holdEnd); if (release) { await this.send('touchEnd', []); await sleep(350) }
  }
  form() { return this.page.locator('.ssg-card-form') }
  async formOpen() { return (await this.form().count()) > 0 }
  field(key) { return this.page.locator(`[data-ssg-card-field="${key}"]`) }
  card(key) { return this.page.locator(`[data-panel="${this.panel}"] .ssg-card[data-row-key="${key}"], .ssg-card[data-row-key="${key}"]`).first() }
  btn(name) { return this.page.locator('.ssg-card-form').getByRole('button', { name, exact: true }) }
  title() { return this.page.evaluate(() => document.querySelector('.ssg-card-form')?.getAttribute('aria-label') ?? null) }
  rows() { return this.page.evaluate((t) => window.app[t].rows(), this.panel) }
  row(id) { return this.page.evaluate(([t, id]) => window.app[t].rows().find((r) => r.id === id) ?? null, [this.panel, id]) }
  log(type) { return this.page.evaluate(([t, type]) => window.app[t].log.filter((l) => !type || l.type === type), [this.panel, type]) }
  saves() { return this.page.evaluate((t) => window.app[t].saves, this.panel) }
  opt(name, v) { return this.page.evaluate(([n, v]) => window.opts[n](v), [`${this.panel}.${name}`, v]) }
  openCard(id) { return this.page.evaluate(([t, id]) => window.app[t].grid().openCard(id), [this.panel, id]) }
  undo() { return this.page.evaluate((t) => window.app[t].grid().undo(), this.panel) }
  redo() { return this.page.evaluate((t) => window.app[t].grid().redo(), this.panel) }
  changes() { return this.page.evaluate((t) => window.app[t].grid().getChanges().rows.map((r) => ({ id: r.rowKey, cols: r.columnKeys })), this.panel) }
  shot(name) { return this.page.screenshot({ path: SHOTS + name + '.png' }) }
}
export function diffRows(a, b) {
  const out = []
  if (a.length !== b.length) out.push(`len ${a.length} -> ${b.length}`)
  const m = new Map(a.map((r) => [r.id, r]))
  for (const r of b) { const o = m.get(r.id); if (!o) { out.push(`new ${r.id}`); continue } for (const k of new Set([...Object.keys(r), ...Object.keys(o)])) if (JSON.stringify(r[k]) !== JSON.stringify(o[k])) out.push(`${r.id}.${k}: ${JSON.stringify(o[k])}→${JSON.stringify(r[k])}`) }
  return out
}
export class Report {
  constructor(name) { this.name = name; this.ok = 0; this.ng = 0 }
  check(label, cond, info = '') { const i = typeof info === 'string' ? info : JSON.stringify(info); if (cond) { this.ok++; console.log('  ok  ', label, i ? `(${i})` : '') } else { this.ng++; console.log('  NG  ', label, i ? `(${i})` : '') } }
  end(errors) { if (errors) this.check('コンソールのエラー・警告なし', errors.length === 0, errors.slice(0, 5)); console.log(`${this.name}: ok ${this.ok} / NG ${this.ng}`) }
}