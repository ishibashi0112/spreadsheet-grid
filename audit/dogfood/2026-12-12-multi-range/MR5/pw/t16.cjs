const L = require('./lib.cjs')
const url = process.argv[2]
;(async () => {
  const { browser, page, logs } = await L.openApp(url)
  const c = (r, k) => L.cell(page, r, k)
  await L.click(page, await c('S00002', 'store'))
  await L.click(page, await c('S00005', 'hours'), 'Control')
  const s = await L.snap(page)
  console.log(url, '|', s.bar, '|', JSON.stringify(s.ranges), '| ov', s.overlays.length)
  console.log(logs.map((l) => l.slice(0, 400)).join('\n'))
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
