const L = require('./lib.cjs')
;(async () => {
  for (let round = 0; round < 2; round++) {
    const { browser, page, logs } = await L.open()
    const tm = async (label, fn) => { const t = Date.now(); await fn(); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); console.log(`r${round} ${label}: ${Date.now() - t}ms`) }
    const hA = await L.colHeader(page, 'applicant'), hN = await L.colHeader(page, 'note'), hD = await L.colHeader(page, 'date')
    await L.clickAt(page, hA)
    await tm('ctrl+colheader 2nd col', () => L.clickAt(page, hN, ['Control']))
    await tm('ctrl+colheader 3rd col', () => L.clickAt(page, hD, ['Control']))
    await tm('Delete 15000 cells', () => page.keyboard.press('Delete'))
    await tm('Ctrl+Z', () => page.keyboard.press('Control+z'))
    await tm('Ctrl+C (3 cols joined)', () => page.keyboard.press('Control+c'))
    const len = await page.evaluate(() => navigator.clipboard.readText().then((t) => t.length))
    console.log(`r${round} clipboard length`, len)
    // 100 ranges via API then Delete
    await page.evaluate(() => window.__app.grid().selectRanges(Array.from({ length: 100 }, (_, i) => ({ type: 'cell', range: { start: { row: i * 40, col: 1 }, end: { row: i * 40 + 30, col: 5 } } }))))
    await page.evaluate(() => window.__app.grid().focus())
    await tm('Delete 100 ranges x 155 cells', () => page.keyboard.press('Delete'))
    const bar = await page.evaluate(() => [...document.querySelectorAll('.ssg-bar--bottom .ssg-bar-chip')].map((c) => c.textContent).filter((t) => t.includes('セル /') || t.startsWith('範囲')).join(' '))
    console.log(`r${round} bar`, bar)
    console.log(logs.join('\n'))
    await browser.close()
  }
})()
