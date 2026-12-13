// React 版の行の編集で、結果(選択)の欄から Tab で測定値へ進んだときの横のスクロールの動きを時系列で見る
const { open, cellBox, installHelpers, editingCol } = require('./lib.cjs')
const url = process.argv[2]
const startCol = process.argv[3] ?? 'name'
const tabs = +(process.argv[4] ?? 3)
;(async () => {
  const { browser, page } = await open(url, { viewport: { width: 640, height: 800 } })
  await installHelpers(page)
  let b = await cellBox(page, 3, startCol)
  await page.mouse.dblclick(b.x, b.y); await page.waitForTimeout(200)
  for (let i = 0; i < tabs; i++) { await page.keyboard.press('Tab'); await page.waitForTimeout(250) }
  console.log('now at', await editingCol(page), await page.evaluate(() => document.activeElement.outerHTML.slice(0, 150)))
  await page.evaluate(() => {
    const sc = document.querySelector('.ssg-scroll-container')
    window.__sl = []
    const t0 = performance.now()
    sc.addEventListener('scroll', () => window.__sl.push(['scroll', Math.round(performance.now() - t0), sc.scrollLeft, document.activeElement?.tagName + '.' + (document.activeElement?.className || '').toString().slice(0, 30)]))
    const loop = () => { window.__sl.push(['raf', Math.round(performance.now() - t0), sc.scrollLeft]); if (performance.now() - t0 < 400) requestAnimationFrame(loop) }
    document.addEventListener('focusin', (e) => window.__sl.push(['focusin', Math.round(performance.now() - t0), sc.scrollLeft, e.target.tagName + '.' + e.target.className]), true)
    requestAnimationFrame(loop)
  })
  await page.keyboard.press('Tab'); await page.waitForTimeout(500)
  const sl = await page.evaluate(() => window.__sl)
  let last = null
  for (const e of sl) { const k = JSON.stringify(e.slice(2)); if (e[0] !== 'raf' || k !== last) console.log(JSON.stringify(e)); if (e[0] === 'raf') last = k }
  console.log('after', await editingCol(page))
  await browser.close()
})()
