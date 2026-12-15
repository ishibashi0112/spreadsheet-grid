const { chromium } = require('playwright')
;(async () => {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 800 } })
  await context.addInitScript(() => {
    window.__printed = []
    const desc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow')
    Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
      configurable: true,
      get() {
        const w = desc.get.call(this)
        if (w && !w.__p) {
          try {
            w.__p = true
            w.print = () => {
              window.__printed.push({ html: w.document.documentElement.outerHTML, active: document.activeElement && (document.activeElement.tagName + '.' + document.activeElement.className) })
              setTimeout(() => w.dispatchEvent(new Event('afterprint')), 200)
            }
          } catch (e) { window.__printErr = String(e) }
        }
        return w
      },
    })
  })
  const page = await context.newPage()
  page.on('console', (m) => { if (m.type() !== 'debug') console.log('[console]', m.type(), m.text().slice(0, 300)) })
  page.on('pageerror', (e) => console.log('[pageerror]', e.message))
  await page.goto('http://localhost:5816/?view=adv')
  await page.waitForTimeout(1000)
  const res = await page.evaluate(async () => {
    const r = await window.__grid.print({ title: 'テスト' })
    return { r, printed: window.__printed.length, ev: window.__iframeEvents, iframes: document.querySelectorAll('iframe').length }
  })
  console.log(JSON.stringify(res))
  await page.waitForTimeout(500)
  console.log('after', await page.evaluate(() => JSON.stringify({ ev: window.__iframeEvents, iframes: document.querySelectorAll('iframe').length, active: document.activeElement.tagName + '.' + document.activeElement.className })))
  const html = await page.evaluate(() => window.__printed[0]?.html)
  require('fs').writeFileSync('out/print-probe.html', html || '')
  console.log('html length', html?.length)
  await browser.close()
})()
