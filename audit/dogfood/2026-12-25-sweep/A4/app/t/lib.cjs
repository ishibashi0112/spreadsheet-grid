const { chromium } = require('playwright'); const fs = require('fs')
const pg = fs.readFileSync(__dirname + '/pg.js', 'utf8')
exports.PORT = { dev: 5440, prod: 5441 }
let browser
exports.open = async (query, { prod = false, page: html = '', quiet } = {}) => {
  browser ??= await chromium.launch({ args: ['--js-flags=--expose-gc'] })
  const context = await browser.newContext({ viewport: { width: 1200, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await context.newPage(); const cons = []; const h = { page, cons, step: 'init' }
  page.on('console', (m) => { if (['warning', 'error'].includes(m.type())) cons.push([h.step, m.type(), m.text().slice(0, 700)]) })
  page.on('pageerror', (e) => cons.push([h.step, 'PAGEERROR', (e.stack || String(e)).slice(0, 1200)]))
  page.on('dialog', (d) => d.dismiss().catch(() => {}))
  await page.goto(`http://localhost:${process.env.PORT || (prod ? 5441 : 5440)}/${html}?${query}`)
  h.ev = (f, a) => page.evaluate(f, a); h.wait = (ms) => page.waitForTimeout(ms); h.close = () => context.close()
  if (!quiet) { await page.waitForSelector('#main .ssg-root', { timeout: 30000 }); await page.evaluate(pg) }
  return h
}
exports.done = () => browser?.close()
exports.rng = (seed) => { let s = seed * 2654435761 >>> 0 || 1; const r = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 }; r.i = (a, b) => a + Math.floor(r() * (b - a + 1)); r.pick = (a) => a[Math.floor(r() * a.length)]; for (let i = 0; i < 5; i++) r(); return r }