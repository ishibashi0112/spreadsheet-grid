// 縦に 72px スクロール 1 回で書き換わる行の style と、作り直されるセルの数
const { open, settle } = require('./lib.cjs')
;(async () => {
  const url = process.argv[2]
  const { browser, page } = await open(url)
  await page.goto(url)
  await page.locator('.ssg-body-cell[data-ssg-col-key="temp"]').nth(3).waitFor({ timeout: 180000 })
  await settle(page, 5); await page.waitForTimeout(1500)
  const b = await page.locator('.ssg-body-cell[data-ssg-col-key="temp"]').nth(3).boundingBox()
  await page.mouse.move(b.x, b.y + 200)
  await page.evaluate(() => {
    window.__mut = { rowStyle: 0, cellStyle: 0, added: 0, removed: 0, text: 0, rows: new Set() }
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'attributes' && m.attributeName === 'style') {
          if (m.target.getAttribute('role') === 'row') { window.__mut.rowStyle++; window.__mut.rows.add(m.target) } else window.__mut.cellStyle++
        }
        if (m.type === 'childList') { window.__mut.added += m.addedNodes.length; window.__mut.removed += m.removedNodes.length }
        if (m.type === 'characterData') window.__mut.text++
      }
    }).observe(document.querySelector('.ssg-root'), { attributes: true, attributeFilter: ['style'], childList: true, subtree: true, characterData: true })
  })
  for (let i = 0; i < 20; i++) { await page.mouse.wheel(0, 72); await page.waitForTimeout(60) }
  await settle(page, 3)
  const r = await page.evaluate(() => ({ ...window.__mut, rows: window.__mut.rows.size, sampleRowStyle: document.querySelector('[role=row][aria-rowindex="30"]')?.getAttribute('style') }))
  console.log(process.argv[3], JSON.stringify(r))
  await browser.close()
})()
