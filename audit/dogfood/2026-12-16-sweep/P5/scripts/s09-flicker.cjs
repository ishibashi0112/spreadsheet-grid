const { open, cell, dumpLogs } = require('./lib.cjs')
const mode = process.argv[2] || 'arrivals-latest'
;(async () => {
  const { browser, page, logs } = await open(mode)
  const ar = (expr) => page.evaluate(`(() => { const s = window.__p5.arrivals; const g = s.grid(); return (${expr}) })()`)
  await page.waitForTimeout(800)
  await ar('(s.serverControl.delayMin = 700, s.serverControl.delayMax = 700)')
  await page.evaluate(() => {
    window.__samples = []
    const t0 = performance.now()
    const tick = () => {
      const el = document.querySelector('.ssg-body-row[data-row-key="7"] [data-ssg-col-key="received"]')
      const t = Math.round(performance.now() - t0)
      const v = el ? el.textContent : '(none)'
      const last = window.__samples[window.__samples.length - 1]
      if (!last || last[1] !== v) window.__samples.push([t, v])
      if (t < 4000) requestAnimationFrame(tick)
    }
    window.__t0 = t0
    requestAnimationFrame(tick)
  })
  await cell(page, '7', 'received').click()
  await page.keyboard.type('88'); await page.keyboard.press('Enter')
  await page.waitForTimeout(4200)
  console.log(mode, 'samples(ms,text)=', JSON.stringify(await page.evaluate(() => window.__samples)))
  console.log('applog', JSON.stringify(await ar('window.__p5.log.slice(-8)')))
  await browser.close()
})()
