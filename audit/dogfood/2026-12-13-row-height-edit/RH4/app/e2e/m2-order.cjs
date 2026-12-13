const { chromium } = require('playwright')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  for (const q of ['refetch=skeleton', 'refetch=keep']) {
    const browser = await chromium.launch()
    const page = await browser.newPage({ viewport: { width: 1000, height: 700 } })
    await page.goto('http://127.0.0.1:5804/min.html?case=server&' + q)
    await page.waitForFunction(() => [...document.querySelectorAll('.ssg-body-row[data-row-index="0"]')].some((r) => r.textContent.includes('名前1')))
    const cell = (i, k) => page.locator(`.ssg-body-row[data-row-index="${i}"] [data-ssg-col-key="${k}"]`).first()
    const ev = () => page.evaluate(() => window.__min.events.map((e) => e.type + (e.data?.reason ? ':' + e.data.reason : '')))
    // 1. 何もしないボタン: 保存はクリックの前か後か
    await cell(0, 'name').dblclick(); await page.keyboard.press('Control+A'); await page.keyboard.type('A1')
    await page.click('[data-testid="noop"]'); await sleep(900)
    console.log(q, 'noop button:', JSON.stringify(await ev()))
    await page.evaluate(() => window.__min.events.length = 0)
    // 2. keep: 再読み込みの後、行へ戻って Enter
    if (q.includes('keep')) {
      await cell(1, 'name').dblclick(); await page.keyboard.press('Control+A'); await page.keyboard.type('B2')
      await page.click('[data-testid="refresh"]'); await sleep(1500)
      console.log(q, 'after refresh click:', JSON.stringify(await ev()), 'strip', await page.evaluate(() => document.querySelector('.ssg-row-edit-strip')?.textContent ?? null))
      await cell(1, 'email').click(); await sleep(200)
      await page.keyboard.press('Enter'); await sleep(900)
      console.log(q, 'click row + Enter:', JSON.stringify(await ev()), 'strip', await page.evaluate(() => document.querySelector('.ssg-row-edit-strip')?.textContent ?? null))
      // 3. keep: プログラムから refreshServerSide() → 取り直しの間に Enter
      await page.evaluate(() => window.__min.events.length = 0)
      await cell(2, 'name').dblclick(); await page.keyboard.press('Control+A'); await page.keyboard.type('C3')
      await page.evaluate(() => window.__grid.current.refreshServerSide())
      await page.keyboard.press('Enter'); await sleep(100)
      console.log(q, 'Enter during refetch:', JSON.stringify(await ev()), 'strip', await page.evaluate(() => document.querySelector('.ssg-row-edit-strip')?.textContent ?? null), 'root', await page.evaluate(() => document.querySelector('.ssg-root').className))
      await sleep(1000)
      await page.keyboard.press('Enter'); await sleep(900)
      console.log(q, 'Enter after refetch:', JSON.stringify(await ev()), 'strip', await page.evaluate(() => document.querySelector('.ssg-row-edit-strip')?.textContent ?? null))
    }
    await browser.close()
  }
})()
