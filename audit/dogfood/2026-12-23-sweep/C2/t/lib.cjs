const { chromium } = require('playwright')
exports.open = async (query, { prod = false, onDiag } = {}) => {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 760 }, deviceScaleFactor: 1 })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const page = await context.newPage()
  const cons = []
  let step = 'init'
  page.on('console', (m) => { if (['warning', 'error'].includes(m.type()) || /STRICT|EFFECT|HUGE|\[/.test(m.text())) cons.push([step, m.type(), m.text().slice(0, 600)]) })
  page.on('pageerror', (e) => cons.push([step, 'PAGEERROR', (e.stack || String(e)).slice(0, 900)]))
  await page.goto(`http://localhost:${prod ? 5632 : 5631}/?${query}`)
  const h = {
    browser, context, page, cons, setStep: (s) => { step = s },
    ev: (f, a) => page.evaluate(f, a), wait: (ms) => page.waitForTimeout(ms),
    cell: (rk, title) => `[data-row-key="${rk}"]`,
    key: async (...ks) => { for (const k of ks) { await page.keyboard.press(k) } },
    clip: () => page.evaluate(() => navigator.clipboard.readText()),
    setClip: (t) => page.evaluate((x) => navigator.clipboard.writeText(x), t),
    close: () => browser.close(),
  }
  return h
}
