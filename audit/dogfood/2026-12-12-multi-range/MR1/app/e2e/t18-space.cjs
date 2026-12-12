const L = require('./lib.cjs')
;(async () => {
  for (const base of ['http://localhost:5781/', 'http://localhost:5791/']) {
    for (const mr of [0, 1]) {
      if (base.includes('5781') && mr) continue
      const { browser, page } = await L.open({ url: `${base}?mr=${mr}` })
      await L.drag(page, ['EX-00002', 'approved'], ['EX-00004', 'approved'])
      if (mr) await L.drag(page, ['EX-00006', 'approved'], ['EX-00007', 'approved'], ['Control'])
      await page.keyboard.press('Space'); await page.waitForTimeout(200)
      const log = await page.evaluate(() => window.__app.log.map((e) => e.diffs.map((d) => `${d.id}:${d.from}->${d.to}`).join(',')))
      console.log(base, 'mr', mr, 'Space ->', JSON.stringify(log))
      await browser.close()
    }
  }
})()
