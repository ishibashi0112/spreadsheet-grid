const { open, settle } = require('./lib.cjs')
;(async () => {
  const url = process.argv[2]
  const { browser, page, consoleLog } = await open(url)
  await page.goto(url)
  await page.locator('.ssg-body-cell').first().waitFor({ timeout: 120000 })
  await settle(page, 3)
  const hdr = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('[role=columnheader]')].slice(0, 12)
    return cells.map((c) => ({ cls: c.className, key: c.getAttribute('data-col-key') || c.getAttribute('data-key'), attrs: [...c.attributes].map(a => a.name + '=' + a.value).join(' ').slice(0, 300), btns: [...c.querySelectorAll('button')].map(b => (b.getAttribute('aria-label') || b.textContent) + '|' + b.className).join(', ') }))
  })
  console.log(JSON.stringify(hdr, null, 1).slice(0, 5000))
  const body = await page.evaluate(() => {
    const c = document.querySelector('.ssg-body-cell[role=gridcell]') || document.querySelector('.ssg-body-cell')
    const r = c.closest('[role=row]')
    return { cell: [...c.attributes].map(a => a.name + '=' + a.value).join(' '), row: [...r.attributes].map(a => a.name + '=' + a.value).join(' ') }
  })
  console.log(JSON.stringify(body, null, 1))
  const gf = await page.evaluate(() => [...document.querySelectorAll('input')].slice(0, 6).map(i => i.outerHTML.slice(0, 300)))
  console.log(gf.join('\n'))
  console.log(consoleLog.join('\n'))
  await browser.close()
})()
