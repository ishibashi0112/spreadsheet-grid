const { chromium } = require('playwright')
;(async () => {
  const url = process.argv[2]
  const b = await chromium.launch()
  const p = await b.newPage({ viewport: { width: 1400, height: 800 } })
  await p.goto(url)
  await p.waitForSelector('.ssg-scroll-container', { timeout: 60000 })
  await p.waitForTimeout(2500)
  const info = await p.evaluate(() => {
    const out = {}
    for (const pane of ['left', 'center', 'right']) {
      const hdrRows = [...document.querySelectorAll(`.ssg-header-row[data-pane="${pane}"]`)]
      out[pane] = hdrRows.map((r) => [...r.querySelectorAll('[data-ssg-col-key]')].map((c) => { const rc = c.getBoundingClientRect(); return `${c.getAttribute('data-ssg-col-key')}@${Math.round(rc.left)}-${Math.round(rc.right)}` }).join(' '))
    }
    const sc = document.querySelector('.ssg-scroll-container')
    const scr = sc.getBoundingClientRect()
    out.sc = [scr.left, scr.right, sc.scrollLeft, sc.clientWidth]
    // pane containers
    out.paneEls = [...document.querySelectorAll('[data-pane]')].filter(e=>!e.classList.contains('ssg-body-row')).slice(0,10).map(e => `${e.className}|${e.getAttribute('data-pane')}|${Math.round(e.getBoundingClientRect().left)}-${Math.round(e.getBoundingClientRect().right)}`)
    return out
  })
  console.log(JSON.stringify(info, null, 1))
  await p.screenshot({ path: process.argv[3] })
  await b.close()
})()