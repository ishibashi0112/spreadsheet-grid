// セル単位の編集で、選択のエディタを開いたまま Tab したときの横のスクロール
const { open, cellBox } = require('./lib.cjs')
;(async () => {
  for (const url of ['http://localhost:5805/?rows=signal&fail=0&edit=cell', 'http://localhost:5815/?fail=0&edit=cell', 'http://localhost:5805/?rows=signal&fail=0', 'http://localhost:5815/?fail=0']) {
    const { browser, page } = await open(url, { viewport: { width: 480, height: 800 } })
    const b = await cellBox(page, 3, 'location')
    await page.mouse.dblclick(b.x, b.y); await page.waitForTimeout(250)
    const open1 = await page.evaluate(() => document.activeElement.getAttribute('aria-label'))
    await page.keyboard.press('Tab'); await page.waitForTimeout(300)
    const r = await page.evaluate(() => { const sc = document.querySelector('.ssg-scroll-container'); const a = document.querySelector('.ssg-body-cell[aria-selected="true"]'); return { sl: sc.scrollLeft, active: a?.getAttribute('data-ssg-col-key'), activeLeft: Math.round(a?.getBoundingClientRect().left) } })
    console.log(url, open1, JSON.stringify(r))
    await browser.close()
  }
})()
