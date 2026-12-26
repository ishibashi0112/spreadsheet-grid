import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
export const { chromium, devices } = require('playwright')
export const BASE = process.env.BASE ?? 'http://localhost:7221/'
export const SHOTS = '/tmp/dog2100/CA2/shots/'
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const launch = () => chromium.launch({ args: ['--no-sandbox'] })
export async function open(browser, query = '', { device = devices['iPhone 13'], viewport, wait = true } = {}) {
  const { defaultBrowserType, ...dev } = device
  const context = await browser.newContext({ ...dev, ...(viewport ? { viewport } : {}) })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.type() + ': ' + m.text().slice(0, 600)) })
  await page.goto(BASE + query)
  if (wait) await page.waitForFunction(() => window.app?.grid?.()?.getRowCounts?.().shown > 0, null, { timeout: 30000 })
  await page.waitForTimeout(600)
  const cdp = await context.newCDPSession(page)
  return new S(page, cdp, errors, context)
}
export class S {
  constructor(page, cdp, errors, context) { Object.assign(this, { page, cdp, errors, context }) }
  send(type, pts) { return this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i })) }) }
  async tapXY(x, y, hold = 40) { await this.send('touchStart', [{ x, y }]); await sleep(hold); await this.send('touchEnd', []); await sleep(150) }
  async tap(loc) { const l = typeof loc === 'string' ? this.page.locator(loc).first() : loc.first(); await l.waitFor({ state: 'visible', timeout: 5000 }); await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(); await this.tapXY(b.x + b.width / 2, b.y + b.height / 2) }
  async drag(from, to, { steps = 12, stepMs = 16, holdEnd = 30, release = true } = {}) {
    await this.send('touchStart', [from])
    for (let i = 1; i <= steps; i++) { await this.send('touchMove', [{ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }]); await sleep(stepMs) }
    await sleep(holdEnd); if (release) { await this.send('touchEnd', []); await sleep(350) }
  }
  card(key) { return this.page.locator(`.ssg-card[data-row-key="${key}"]`) }
  field(key) { return this.page.locator(`[data-ssg-card-field="${key}"]`) }
  form() { return this.page.locator('.ssg-card-form') }
  async openCard(key) { await this.tap(this.card(key)); await this.form().waitFor({ timeout: 5000 }); await sleep(350) }
  main() { return this.page.locator('.ssg-card-form-main') }
  async title() { return this.page.locator('.ssg-card-form-title').textContent().catch(() => null) }
  rows() { return this.page.evaluate(() => window.app.rows()) }
  server(f = 's => s.rows') { return this.page.evaluate(`(${f})(window.app.server)`) }
  log() { return this.page.evaluate(() => window.app.log.map((x) => x)) }
  clearLog() { return this.page.evaluate(() => { window.app.log.length = 0 }) }
  shot(n) { return this.page.screenshot({ path: SHOTS + n + '.png' }) }
  /** 編集画面の中の文字 */
  async text() { return (await this.form().innerText().catch(() => '(閉)')) }
}
export function diff(a, b) {
  const out = []; if (a.length !== b.length) out.push(`len ${a.length}->${b.length}`)
  const m = new Map(a.map((r) => [r.id, r]))
  for (const r of b) { const o = m.get(r.id); if (!o) { out.push('new ' + r.id); continue } for (const k of new Set([...Object.keys(r), ...Object.keys(o)])) if (JSON.stringify(r[k]) !== JSON.stringify(o[k])) out.push(`${r.id}.${k}:${JSON.stringify(o[k])}→${JSON.stringify(r[k])}`) }
  return out
}
export class R {
  constructor(n) { this.n = n; this.ok = 0; this.ng = 0 }
  check(l, c, info = '') { if (c) this.ok++; else this.ng++; console.log(c ? '  ok  ' : '  NG  ', l, info !== '' ? `(${typeof info === 'string' ? info : JSON.stringify(info)})` : '') }
  end() { console.log(`${this.n}: ok ${this.ok} / NG ${this.ng}`) }
}
export async function run(name, fn) { const b = await launch(); const r = new R(name); try { await fn(b, r) } catch (e) { console.log('例外', e.stack.slice(0, 900)); r.ng++ } finally { await b.close(); r.end() } }