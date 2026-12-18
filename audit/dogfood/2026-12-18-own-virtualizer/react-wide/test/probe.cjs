const { chromium } = require('playwright')
;(async () => {
  const b = await chromium.launch()
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } })
  const errs = []
  p.on('pageerror', (e) => errs.push('pageerror ' + e.message))
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text()) })
  await p.goto(process.argv[2] || 'http://127.0.0.1:4402/')
  await p.waitForSelector('.ssg-scroll-container')
  await p.waitForTimeout(500)
  const info = await p.evaluate(() => {
    const root = document.querySelector('[data-testid=grid-panel] .ssg-root')
    const hdrs = [...root.querySelectorAll('[role=columnheader]')].slice(0, 6).map((e) => e.outerHTML.slice(0, 400))
    const panes = [...root.querySelectorAll('[data-pane]')].slice(0, 8).map((e) => e.tagName + ' ' + e.className + ' pane=' + e.getAttribute('data-pane') + ' role=' + e.getAttribute('role'))
    const sc = root.querySelector('.ssg-scroll-container')
    return { hdrs, panes, sc: { sw: sc.scrollWidth, cw: sc.clientWidth, sl: sc.scrollLeft } }
  })
  console.log(JSON.stringify(info, null, 1))
  console.log(errs.join('\n'))
  await b.close()
})()