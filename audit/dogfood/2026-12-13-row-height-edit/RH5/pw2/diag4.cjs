const { open, cellBox } = require('../pw/lib.cjs')
const scen = {
  'cell edit + sort': async (p) => { const b = await cellBox(p, 9, 'inspector'); await p.mouse.dblclick(b.x, b.y); await p.keyboard.type('S'); await p.evaluate(() => window.__rh5.grid().applyState({ sort: [{ columnKey: 'value', direction: 'desc' }] })) },
  'cell edit + filter out': async (p) => { const b = await cellBox(p, 10, 'inspector'); await p.mouse.dblclick(b.x, b.y); await p.keyboard.type('S'); await p.evaluate(() => window.__rh5.grid().applyState({ filters: { columnFilters: { result: { kind: 'set', values: ['不良'] } } } })) },
}
;(async () => {
  for (const url of [process.argv[2], process.argv[3]]) for (const [name, fn] of Object.entries(scen)) {
    const { browser, page, consoleMsgs } = await open(url)
    const n0 = consoleMsgs.length
    await fn(page); await page.waitForTimeout(500)
    const d = {}
    for (const m of consoleMsgs.slice(n0)) { const mm = m.match(/effect "([^"]+)"/); if (mm) d[mm[1]] = (d[mm[1]] ?? 0) + 1 }
    console.log(url.padEnd(48), name, JSON.stringify(d))
    await browser.close()
  }
})()
