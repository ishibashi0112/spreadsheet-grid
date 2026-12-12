const { chromium } = require('playwright')
;(async () => {
  const browser = await chromium.launch()
  for (const [label, url] of [['cand', 'http://localhost:5793/minimal.html'], ['1.18', 'http://localhost:5783/minimal.html']]) {
    const page = await browser.newPage()
    const r = await page.goto(url).catch((e) => null)
    if (!r || !r.ok()) { console.log(label, 'no minimal page'); await page.close(); continue }
    await page.waitForSelector('.ssg-body-row')
    const out = await page.evaluate(() => {
      const g = window.__grid
      g.selectRange({ start: { row: 1, col: 1 }, end: { row: 2, col: 1 } })
      const s = g.getSelection()
      const same = s === g.getSelection()
      try { s.range.end.row = 9 } catch (e) { return 'frozen ' + e.message }
      return JSON.stringify({ same, after: g.getSelection() })
    })
    console.log(label, 'getSelection mutate', out)
    if (label === 'cand') {
      const out2 = await page.evaluate(() => {
        const g = window.__grid
        g.selectRanges([{ type: 'cell', range: { start: { row: 1, col: 1 }, end: { row: 2, col: 1 } } }, { type: 'cell', range: { start: { row: 5, col: 2 }, end: { row: 5, col: 2 } } }])
        const a = g.getSelectionRanges()
        a[0].range.end.row = 9
        return JSON.stringify(g.getSelectionRanges())
      })
      console.log(label, 'ranges mutate', out2)
      const ov = await page.$$eval('.ssg-selection-overlay', (els) => els.map((e) => Math.round(e.getBoundingClientRect().height)))
      console.log('overlay heights', ov)
      await page.focus('.ssg-root [role=grid]').catch(() => {})
      await page.evaluate(() => window.__grid.focus())
      await page.keyboard.press('Delete'); await page.waitForTimeout(300)
      console.log('changed', await page.evaluate(() => { const c = window.__changes; const last = c[c.length - 1]; if (!last) return 'none'; const d = []; last.next.forEach((r, i) => { const p = last.prev[i]; for (const k of Object.keys(r)) if (r[k] !== p[k]) d.push(i + ':' + k) }); return d.join(',') }))
    }
    await page.close()
  }
  await browser.close()
})()
