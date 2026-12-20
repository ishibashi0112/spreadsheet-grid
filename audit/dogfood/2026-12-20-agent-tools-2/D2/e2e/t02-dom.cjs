const { open, show } = require('./lib.cjs')
;(async () => {
  const t = await open()
  show('row html', await t.page.evaluate(() => {
    const els = [...document.querySelectorAll('.ssg-body-row[data-row-key="P1-1"]')]
    return els.map((e) => e.outerHTML.slice(0, 2500))
  }))
  show('rowheader', await t.page.evaluate(() => {
    const el = document.querySelector('[data-ssg-pane]') 
    return [...document.querySelectorAll('.ssg-row-header-cell')].slice(0,2).map((e) => e.outerHTML.slice(0, 1500))
  }))
  await t.browser.close()
})()