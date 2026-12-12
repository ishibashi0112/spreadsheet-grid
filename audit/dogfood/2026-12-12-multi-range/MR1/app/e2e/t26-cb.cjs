const L = require('./lib.cjs')
;(async () => {
  for (const [base, mr] of [['http://localhost:5781/', 0], ['http://localhost:5791/', 0], ['http://localhost:5791/', 1]]) {
    const { browser, page } = await L.open({ url: `${base}?mr=${mr}` })
    await L.click(page, 'EX-00001', 'applicant')
    for (const [rk, mods] of [['EX-00003', ['Control']], ['EX-00004', ['Shift']]]) {
      const cb = await page.locator(`[data-row-key="${rk}"] [data-ssg-col-key="approved"] [role="checkbox"]`).boundingBox()
      await L.clickAt(page, { x: cb.x + cb.width / 2, y: cb.y + cb.height / 2 }, mods); await page.waitForTimeout(150)
      const s = await L.snapshot(page)
      console.log(base.slice(-5, -1), 'mr' + mr, mods.join('+').padEnd(8), 'diff', JSON.stringify(await page.evaluate(() => window.__app.log.flatMap((e) => e.diffs.map((d) => `${d.id}.${d.key}:${d.to}`)))), '| ranges', s.ranges.map(L.fmtRange).join(' '))
    }
    await browser.close()
  }
})()
