// stopRowEdit() の直後に rows() / getChanges() は新しい値か
const { open, cellBox } = require('./lib.cjs')
const url = process.argv[2]
;(async () => {
  const { browser, page } = await open(url)
  const b = await cellBox(page, 2, 'inspector')
  await page.mouse.dblclick(b.x, b.y); await page.waitForTimeout(200)
  await page.keyboard.press('Control+A'); await page.keyboard.type('直後の値')
  const r = await page.evaluate(() => {
    const ok = window.__rh5.grid().stopRowEdit()
    const fromRows = window.__rh5.rows().find((x) => x.id === 2).inspector
    const ch = window.__rh5.grid().getChanges()
    return { ok, fromRows, changes: ch.rows.map((c) => c.row.inspector), latest: window.__rh5.latestRows?.()?.find?.((x) => x.id === 2)?.inspector }
  })
  console.log(url, JSON.stringify(r))
  await browser.close()
})()
