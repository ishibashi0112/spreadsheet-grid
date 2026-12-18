const { chromium } = require('playwright')
;(async () => {
  const url = process.argv[2]
  const b = await chromium.launch()
  const p = await b.newPage({ viewport: { width: 1400, height: 800 } })
  const logs = []
  p.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`))
  p.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`))
  await p.goto(url)
  await p.waitForSelector('.ssg-scroll-container', { timeout: 60000 })
  await p.waitForTimeout(1500)
  const info = await p.evaluate(() => {
    const sc = document.querySelector('.ssg-scroll-container')
    const hdrs = [...document.querySelectorAll('[role="columnheader"]')].slice(0, 12).map((e) => ({ cls: e.className, attrs: [...e.attributes].map((a) => `${a.name}=${a.value}`).join(' '), text: e.textContent.slice(0, 30) }))
    const rows = [...document.querySelectorAll('[role="row"]')].slice(0, 6).map((e) => ({ cls: e.className, attrs: [...e.attributes].map((a) => `${a.name}=${a.value}`).join(' ') }))
    const cell = document.querySelector('.ssg-body-cell')
    return { sc: sc && { cls: sc.className, sw: sc.scrollWidth, cw: sc.clientWidth }, hdrs, rows, cell: cell && [...cell.attributes].map((a) => `${a.name}=${a.value}`).join(' ') }
  })
  console.log(JSON.stringify(info, null, 1))
  console.log(logs.join('\n'))
  await p.screenshot({ path: '/tmp/df-vc/inspect.png' })
  await b.close()
})()