// 大きな範囲の Delete / 貼り付け / 元に戻す の時間(本番ビルド)
const L = require('./lib.cjs')
const url = process.argv[2]
;(async () => {
  const { browser, page, logs } = await L.openApp(url)
  const timed = async (key) => {
    await page.evaluate(() => { window.__changes.length = 0; window.__t0 = 0; document.addEventListener('keydown', () => { if (!window.__t0) window.__t0 = performance.now() }, { capture: true, once: true }) })
    await page.keyboard.press(key)
    return page.evaluate(() => new Promise((res) => {
      const poll = () => { if (window.__changes.length) requestAnimationFrame(() => requestAnimationFrame(() => res(Math.round(performance.now() - window.__t0)))); else setTimeout(poll, 5) }
      poll()
    }))
  }
  const res = []
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => window.__shift.selectRanges([{ type: 'col', startCol: 2, endCol: 2 }, { type: 'col', startCol: 5, endCol: 6 }]))
    await page.locator('.ssg-shell').first().focus()
    const del = await timed('Delete')
    const undo = await timed('Control+z')
    // 1 セルの貼り付けを 3 列へ
    await page.evaluate(() => navigator.clipboard.writeText('8'))
    await page.evaluate(() => window.__shift.selectRanges([{ type: 'col', startCol: 5, endCol: 5 }, { type: 'col', startCol: 3, endCol: 3 }]))
    const paste = await timed('Control+v')
    const undo2 = await timed('Control+z')
    const bar = (await L.snap(page)).bar
    res.push({ del, undo, paste, undo2, bar })
  }
  console.log(url, JSON.stringify(res), logs.length ? logs.map((l) => l.slice(0, 150)) : '')
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
