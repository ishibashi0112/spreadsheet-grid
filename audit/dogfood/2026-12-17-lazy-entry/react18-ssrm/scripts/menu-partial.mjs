// 一部だけ見えているセルを右クリックしたとき、メニューが開くか
import { open, sleep, interesting, waitForGrid, step, cell } from './lib.mjs'
const mode = process.argv[2] ?? 'standard'
const top = Number(process.argv[3] ?? 300)
const { browser, page, consoleMessages } = await open()
await waitForGrid(page, 't2')
await page.evaluate((m) => window.__app.setT2({ contextMenu: m }), mode)
await sleep(1500)
await page.evaluate((t) => window.__app.t2().setScrollPosition({ top: t }), top); await sleep(400)
const res = []
for (const row of [7, 8]) {
  const geo = await page.evaluate((row) => {
    const sc = document.querySelector('[data-testid=t2] .ssg-scroll-container').getBoundingClientRect()
    const header = document.querySelector('[data-testid=t2] .ssg-header-row, [data-testid=t2] [role=row][aria-rowindex="1"]')?.getBoundingClientRect()
    const el = document.querySelector(`[data-testid=t2] [role=row][data-row-index="${row}"] [data-ssg-col-key="name"]`)
    const r = el?.getBoundingClientRect()
    return r ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right, scTop: sc.top, scBottom: sc.bottom, headerBottom: header?.bottom } : null
  }, row)
  if (!geo) { res.push({ row, geo: null }); continue }
  const visTop = Math.max(geo.top, geo.headerBottom ?? geo.scTop)
  const visBottom = Math.min(geo.bottom, geo.scBottom)
  const y = (visTop + visBottom) / 2
  const before = await page.evaluate(() => window.__app.t2().getScrollPosition().top)
  await page.mouse.click((geo.left + geo.right) / 2, y, { button: 'right' })
  const seen = []
  for (let i = 0; i < 6; i++) { seen.push(await page.evaluate(() => document.querySelectorAll('[role=menu]').length)); await sleep(100) }
  const after = await page.evaluate(() => window.__app.t2().getScrollPosition().top)
  res.push({ row, visiblePx: Math.round(visBottom - visTop), cellPx: Math.round(geo.bottom - geo.top), scroll: [before, after], menu: seen.join(',') })
  await page.keyboard.press('Escape'); await sleep(300)
  await page.evaluate((t) => window.__app.t2().setScrollPosition({ top: t }), top); await sleep(300)
}
console.log(await page.evaluate(() => window.__app.entry), mode, JSON.stringify(res))
console.log(JSON.stringify(interesting(consoleMessages).map((m) => m.text.slice(0, 200))))
await browser.close()
