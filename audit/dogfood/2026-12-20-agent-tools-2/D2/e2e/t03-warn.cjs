const { open, show } = require('./lib.cjs')
;(async () => {
  for (const q of ['', '?nohidden=1']) {
    const t = await open(q)
    await t.page.waitForTimeout(500)
    show('warnings ' + q, t.warnings().map((w) => w.text.slice(0, 200)))
    await t.browser.close()
  }
})()