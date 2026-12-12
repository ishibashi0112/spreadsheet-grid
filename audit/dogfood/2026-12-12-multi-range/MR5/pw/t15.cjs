// スクロールで使い回した行の aria-selected と範囲の一致(Solid の行の使い回し)
const L = require('./lib.cjs')
const url = process.argv[2], h = process.argv[3] || '__shift'
;(async () => {
  const { browser, page, logs } = await L.openApp(url)
  const check = (n) => page.evaluate(([h, n]) => {
    const g = window[h]
    const ranges = g.getSelectionRanges()
    const colCount = [...document.querySelectorAll('[role="columnheader"][data-ssg-col-key]')].length
    const inR = (r, c) => ranges.some((x) => x.type === 'row' ? r >= x.startRow && r <= x.endRow : x.type === 'col' ? c >= x.startCol && c <= x.endCol : r >= Math.min(x.range.start.row, x.range.end.row) && r <= Math.max(x.range.start.row, x.range.end.row) && c >= Math.min(x.range.start.col, x.range.end.col) && c <= Math.max(x.range.start.col, x.range.end.col))
    let bad = [], ok = 0
    const sc = document.querySelector('.ssg-scroll-container').getBoundingClientRect()
    for (const cell of document.querySelectorAll('[role="row"][data-row-index] [role="gridcell"]')) {
      const b = cell.getBoundingClientRect()
      if (b.bottom < sc.top + 40 || b.top > sc.bottom || b.right < sc.left || b.left > sc.right) continue
      const row = cell.closest('[role="row"]')
      const r = Number(row.getAttribute('data-row-index'))
      const c = Number(cell.getAttribute('aria-colindex')) - 2
      const exp = inR(r, c)
      const got = cell.getAttribute('aria-selected') === 'true'
      if (exp !== got) bad.push(`${row.getAttribute('data-row-key')}/${cell.getAttribute('data-ssg-col-key')} r${r}c${c} exp${exp} got${got}`)
      else ok++
    }
    return `${n}: ok ${ok} bad ${bad.length} ${bad.slice(0, 5).join('; ')}`
  }, [h, n])
  await page.evaluate((h) => window[h].selectRanges([
    { type: 'cell', range: { start: { row: 1, col: 2 }, end: { row: 3, col: 3 } } },
    { type: 'col', startCol: 5, endCol: 5 },
    { type: 'row', startRow: 3005, endRow: 3006 },
    { type: 'cell', range: { start: { row: 3010, col: 1 }, end: { row: 3012, col: 6 } } },
  ]), h)
  await page.locator('.ssg-shell').first().focus()
  console.log(await check('top'))
  const sc = await page.locator('.ssg-scroll-container').first().boundingBox()
  await page.mouse.move(sc.x + 500, sc.y + 300)
  for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 300); await page.waitForTimeout(60) }
  console.log(await check('small scrolls'))
  await page.evaluate((h) => window[h].scrollToRow(3000, { align: 'start' }), h)
  await page.waitForTimeout(400)
  console.log(await check('jump 3000'))
  for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, 150); await page.waitForTimeout(60) }
  console.log(await check('scroll in 3000s'))
  // Ctrl+クリックでさらに足す(使い回した行の上で)
  const cells = await page.locator('[role="row"][data-row-index="3015"] [data-ssg-col-key="memo"]').first().boundingBox()
  await L.click(page, { x: cells.x + 20, y: cells.y + 10 }, 'Control')
  console.log(await check('ctrl click reused row'), JSON.stringify((await L.snap(page, h)).bar))
  await page.evaluate((h) => window[h].scrollToTop(), h)
  await page.waitForTimeout(400)
  console.log(await check('back top'))
  console.log(logs.map((l) => l.slice(0, 200)).join('\n'))
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
