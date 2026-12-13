const { chromium } = require('playwright')
;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  const msgs = []
  page.on('console', (m) => msgs.push(m.type() + ': ' + m.text().slice(0, 70)))
  page.on('pageerror', (e) => msgs.push('pageerror: ' + e))
  await page.goto('http://localhost:5801/repro/nested.html')
  await page.waitForSelector('.ssg-body-row')
  const box = async (ri, k) => page.evaluate(({ ri, k }) => { const r = document.querySelector(`.ssg-body-row[data-row-index="${ri}"] [data-ssg-col-key="${k}"]`).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } }, { ri, k })
  let b = await box(0, 'qty'); await page.mouse.dblclick(b.x, b.y)        // 行の編集を始める
  b = await box(0, 'customer'); await page.mouse.click(b.x, b.y)           // 同じ行の読み取り専用の欄を押す(エディタが閉じる)
  await page.keyboard.press('ArrowRight')                                   // 数量の欄へ
  await page.keyboard.press('Delete')                                       // 数量を消す(下書きへ)
  await page.keyboard.press('Enter')                                        // 保存
  await page.waitForTimeout(300)
  console.log(JSON.stringify(await page.evaluate(() => window.__calls)))
  console.log(JSON.stringify(msgs.filter((m) => !/vite|DevTools/.test(m))))
  await browser.close()
})()
