const { chromium } = require('playwright')
;(async () => {
  const b = await chromium.launch()
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } })
  await p.goto(process.argv[2] || 'http://127.0.0.1:4402/')
  await p.waitForSelector('.ssg-scroll-container')
  await p.waitForTimeout(500)
  const r = await p.evaluate(() => {
    const root = document.querySelector('[data-testid=grid-panel] .ssg-root')
    const sc = root.querySelector('.ssg-scroll-container')
    const rr = (e) => { const x = e.getBoundingClientRect(); return [Math.round(x.left), Math.round(x.right), Math.round(x.top), Math.round(x.bottom)] }
    const out = { sc: rr(sc), scCW: sc.clientWidth, scCH: sc.clientHeight }
    for (const pane of ['left','center','right']) {
      const h = root.querySelector(`.ssg-header-row[data-pane=${pane}]`)
      out['hdr_' + pane] = rr(h)
      out['hdrparent_' + pane] = h.parentElement.className + ' ' + rr(h.parentElement)
    }
    out.centerPane = rr(root.querySelector('.ssg-center-pane'))
    const lp = root.querySelector('.ssg-left-pane, .ssg-pinned-left, [class*=left-pane]')
    out.lp = lp ? lp.className + rr(lp) : null
    out.innerRow = [...root.querySelector('.ssg-inner-row').children].map((c) => c.className + ' ' + rr(c))
    return out
  })
  console.log(JSON.stringify(r, null, 1))
  await b.close()
})()