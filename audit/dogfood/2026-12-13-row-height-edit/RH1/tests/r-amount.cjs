const { chromium } = require('playwright')
;(async () => {
  const browser = await chromium.launch()
  for (const mode of ['row', 'cell']) {
    const page = await browser.newPage()
    const warns = []
    page.on('console', (m) => { if (m.type() === 'warning') warns.push(m.text().slice(0, 60)) })
    await page.goto(`http://localhost:5801/repro/amount.html?mode=${mode}`)
    await page.waitForSelector('.ssg-body-row')
    const box = async (ri, k) => page.evaluate(({ ri, k }) => { const r = document.querySelector(`.ssg-body-row[data-row-index="${ri}"] [data-ssg-col-key="${k}"]`).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } }, { ri, k })
    let b = await box(0, 'qty')
    if (mode === 'row') { await page.mouse.dblclick(b.x, b.y); await page.waitForTimeout(100) }
    b = await box(0, 'total'); await page.mouse.click(b.x, b.y)
    await page.keyboard.press('Shift+ArrowLeft'); await page.keyboard.press('Delete'); await page.waitForTimeout(100)
    if (mode === 'row') await page.keyboard.press('Enter')
    await page.waitForTimeout(200)
    console.log(mode, 'onRowsChange calls', JSON.stringify(await page.evaluate(() => window.__calls)), 'warnings', JSON.stringify(warns))
    await page.close()
  }
  await browser.close()
})()
