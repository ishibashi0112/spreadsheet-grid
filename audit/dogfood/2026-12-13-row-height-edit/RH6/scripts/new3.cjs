// 行ごとの高さ: 上の行の高さが変わっても見ている行が動かないか / 30 万行(合計 > 15M)の端
const { chromium } = require('playwright')
const { settle } = require('./lib.cjs')
;(async () => {
  const port = process.argv[2] || 5816
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  const cons = []
  page.on('console', (m) => { if (!/vite|DevTools/.test(m.text())) cons.push(`[${m.type()}] ${m.text()}`) })
  page.on('pageerror', (e) => cons.push(`[pageerror] ${e.message}`))
  const vis = () => page.evaluate(() => {
    const sc = document.querySelector('.ssg-scroll-container')
    const top = sc.getBoundingClientRect().top
    const rows = [...document.querySelectorAll('[data-pane="center"].ssg-body-row')].map((r) => { const b = r.getBoundingClientRect(); return { i: Number(r.getAttribute('data-row-index')), t: Math.round(b.top), h: Math.round(b.height) } }).sort((a, b) => a.t - b.t)
    const gaps = []
    for (let k = 1; k < rows.length; k++) if (rows[k].t !== rows[k - 1].t + rows[k - 1].h) gaps.push(`${rows[k - 1].i}->${rows[k].i}`)
    const firstVisible = rows.find((r) => r.t + r.h > top + 80) // 見出し + 固定行の下
    return { scrollTop: Math.round(sc.scrollTop), scrollHeight: sc.scrollHeight, first: firstVisible, gaps, n: rows.length, last: rows[rows.length - 1] }
  })
  await page.goto(`http://127.0.0.1:${port}/new.html?n=2000`)
  await page.waitForSelector('.ssg-body-row')
  await settle(page, 300)
  await page.evaluate(() => window.__grid.scrollToRow(100, { align: 'start' }))
  await settle(page, 300)
  const before = await vis()
  console.log('before', JSON.stringify(before))
  // 画面より上の行 5 つの memo を長くする(高さ 36 → 72)
  const r = await page.evaluate(() => window.__grid.setCellValues([0, 2, 4, 8, 10].map((i) => ({ rowKey: window.__rows()[i].id, columnKey: 'memo', value: 'とても長いメモ。'.repeat(8) }))))
  await settle(page, 300)
  const after = await vis()
  console.log('setCellValues', JSON.stringify(r))
  console.log('after ', JSON.stringify(after))
  // 30 万行
  for (const n of [400000]) {
    await page.goto(`http://127.0.0.1:${port}/new.html?n=${n}`)
    await page.waitForSelector('.ssg-body-row')
    await settle(page, 500)
    console.log(n, 'load', JSON.stringify(await vis()))
    await page.locator('.ssg-body-row[data-row-index="0"] [data-ssg-col-key="name"]').first().click()
    await page.keyboard.press('Control+End')
    await settle(page, 400)
    const end = await vis()
    console.log(n, 'Ctrl+End', JSON.stringify(end), await page.evaluate(() => document.activeElement?.getAttribute('aria-activedescendant')))
    await page.screenshot({ path: `/tmp/dogfood-rh/RH6/out/new3-${n}-end.png` })
    for (const target of [200000, 399990, 77777]) {
      await page.evaluate((t) => window.__grid.scrollToRow(t, { align: 'start' }), target)
      await settle(page, 300)
      console.log(n, 'scrollToRow', target, JSON.stringify(await vis()))
    }
    // 真ん中で行の編集
    await page.evaluate(() => window.__grid.scrollToRow(200000, { align: 'start' }))
    await settle(page, 300)
    const box = await page.locator('[data-pane="center"].ssg-body-row[data-row-index="200002"] [data-ssg-col-key="name"]').boundingBox()
    await page.mouse.dblclick(box.x + 10, box.y + box.height / 2)
    await settle(page)
    await page.keyboard.type('Z')
    await page.keyboard.press('Enter')
    await settle(page, 300)
    console.log(n, 'edit mid', JSON.stringify(await page.evaluate(() => ({ log: window.__log.splice(0).map((l) => l.type + (l.reason ? ':' + l.reason : '')), name: window.__rows()[200002].name }))), JSON.stringify(await vis()))
  }
  console.log('console', cons)
  await browser.close()
})()
