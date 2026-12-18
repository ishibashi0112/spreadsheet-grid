const { chromium } = require('playwright')
;(async () => {
  const b = await chromium.launch()
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } })
  await p.goto(process.argv[2] || 'http://127.0.0.1:4402/')
  await p.waitForSelector('.ssg-scroll-container')
  await p.waitForTimeout(500)
  const info = await p.evaluate(() => {
    const root = document.querySelector('[data-testid=grid-panel] .ssg-root')
    const row = root.querySelector('.ssg-body-row[data-pane=center]')
    const cells = [...row.children].slice(0, 3).map((e) => e.outerHTML.slice(0, 300))
    const hr = [...root.querySelectorAll('.ssg-header-row')].map((e) => e.className + ' pane=' + e.getAttribute('data-pane') + ' n=' + e.children.length + ' parent=' + e.parentElement.className)
    const blocks = [...root.querySelectorAll('.ssg-col-group-block')].map((e) => 'pane=' + e.getAttribute('data-pane') + ' n=' + e.children.length + ' ' + e.innerHTML.slice(0, 100))
    const chain = []
    let el = row
    while (el && el !== root) { chain.push(el.tagName + '.' + el.className + ' ' + (el.getAttribute('style') || '').slice(0, 120)); el = el.parentElement }
    return { cells, hr, blocks, chain, rowsCenter: root.querySelectorAll('.ssg-body-row[data-pane=center]').length }
  })
  console.log(JSON.stringify(info, null, 1))
  await b.close()
})()