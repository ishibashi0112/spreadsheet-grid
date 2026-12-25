import { createRequire } from 'node:module'
const { chromium } = createRequire('/opt/')('playwright')
export const B = process.env.B ?? 'http://127.0.0.1:5360/'
let br
export async function open(s, { ctx = {}, init, args, path } = {}) {
  br ??= await chromium.launch({ args })
  const c = await br.newContext({ viewport: { width: 1300, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], ...ctx })
  await c.addInitScript(() => {
    const L = (window.__L = {}); for (const [n, t] of [['w', window], ['d', document]]) { const a = t.addEventListener, r = t.removeEventListener, m = new Map(); t.addEventListener = function (k, f, o) { const cap = typeof o === 'object' ? !!o?.capture : !!o; const key = k + '|' + cap; if (!m.has(key)) m.set(key, new Set()); const st = m.get(key); if (!st.has(f)) { st.add(f); L[n + ':' + k] = (L[n + ':' + k] ?? 0) + 1 } return a.call(this, k, f, o) }; t.removeEventListener = function (k, f, o) { const cap = typeof o === 'object' ? !!o?.capture : !!o; const st = m.get(k + '|' + cap); if (st?.delete(f)) L[n + ':' + k]--; return r.call(this, k, f, o) } }
  })
  if (init) await c.addInitScript(init)
  const p = await c.newPage(); p.setDefaultTimeout(Number(process.env.TO ?? 20000)); p.errs = []
  p.on('pageerror', (e) => p.errs.push('PE ' + e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && p.errs.push(m.type() + ' ' + m.text().slice(0, 4000)))
  if (process.env.CSS) await c.addInitScript((css) => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.append(s) }), process.env.CSS)
  await p.goto(path ?? `${B}?s=${s}`)
  return p
}
export const done = async () => { await br?.close(); }
export const w = (p, ms = 150) => p.waitForTimeout(ms)
let f = 0
export const ck = (n, ok, d) => { if (!ok) f++; console.log(ok ? 'ok  ' : 'FAIL', n, d === undefined ? '' : JSON.stringify(d)) }
export const cell = (p, r, c, root = '.ssg-root') => p.locator(`${root} [data-row-key="${r}"] [data-ssg-col-key="${c}"]`).first()
export const ev = (p, id, t) => p.evaluate(([id, t]) => window.__ev.filter((e) => (!id || e[0] === id) && (!t || e[1] === t)), [id, t])
export const clr = (p) => p.evaluate(() => { window.__ev.length = 0 })
process.on('uncaughtException',e=>{console.log('!!',String(e.message).replace(/\s+/g,' ').slice(0,300));process.exit(1)})