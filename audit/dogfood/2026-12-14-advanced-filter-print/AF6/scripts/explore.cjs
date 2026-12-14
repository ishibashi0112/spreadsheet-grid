const { chromium } = require('playwright')
;(async () => {
  const url = process.argv[2]
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: 1 })
  page.on('console', (m) => console.log('[console]', m.type(), m.text().slice(0, 300)))
  page.on('pageerror', (e) => console.log('[pageerror]', e.message))
  await page.goto(url)
  await page.waitForTimeout(1500)
  const items = await page.evaluate(() => {
    const out = []
    for (const el of document.querySelectorAll('input,button,[role="button"],[role="combobox"],[role="tab"]')) {
      out.push(`${el.tagName} role=${el.getAttribute('role')} name=${el.getAttribute('aria-label') ?? ''} ph=${el.getAttribute('placeholder') ?? ''} text=${(el.textContent||'').trim().slice(0,40)} cls=${(el.className||'').toString().slice(0,60)}`)
    }
    return out
  })
  console.log(items.join('\n'))
  await page.screenshot({ path: process.argv[3] })
  await browser.close()
})()
