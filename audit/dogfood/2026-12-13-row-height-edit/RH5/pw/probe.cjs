const { open, cellBox, activeInfo } = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await open(`http://localhost:5805/?rows=signal&fail=0`)
  const b = await cellBox(page, 1, 'name')
  await page.mouse.dblclick(b.x, b.y)
  await page.waitForTimeout(200)
  const info = await page.evaluate(() => {
    const a = document.activeElement
    const chain = []
    let e = a
    while (e && chain.length < 8) { chain.push(`${e.tagName}.${e.className}[${[...e.attributes].filter(x => x.name.startsWith('data-')).map(x => x.name + '=' + x.value).join(',')}]`); e = e.parentElement }
    const strip = document.querySelector('[data-ssg-row-edit-strip]')
    return { chain, strip: strip?.outerHTML, activeCells: [...document.querySelectorAll('.ssg-body-cell--active, .ssg-body-cell--editing')].map(c => c.className + ' ' + c.getAttribute('data-ssg-col-key')) }
  })
  console.log(JSON.stringify(info, null, 1))
  await browser.close()
})()
