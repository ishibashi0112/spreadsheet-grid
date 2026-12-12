const L = require('./lib.cjs')
const nb = (page) => page.evaluate(() => { const n = document.querySelector('.ssg-grid-notice'); if (!n) return null; const r = n.getBoundingClientRect(); const root = document.querySelector('.ssg-root').getBoundingClientRect(); return { notice: [r.left, r.top, r.right, r.bottom].map(Math.round), root: [root.left, root.top, root.right, root.bottom].map(Math.round), vw: innerWidth, vh: innerHeight } })
;(async () => {
  {
    const { browser, page } = await L.open({ viewport: { width: 1400, height: 800 } })
    // 一番下に見えている行
    const keys = await page.evaluate(() => { const rows = [...document.querySelectorAll('[data-pane="center"][data-row-key]')]; const bar = document.querySelector('.ssg-bar--bottom').getBoundingClientRect().top; return rows.filter((r) => r.getBoundingClientRect().bottom <= bar).map((r) => r.getAttribute('data-row-key')) })
    const last = keys.at(-1)
    await L.click(page, 'EX-00001', 'applicant'); await L.click(page, last, 'amount', ['Control'])
    await page.keyboard.press('Control+c'); await page.waitForTimeout(150)
    console.log('bottom row', last, JSON.stringify(await nb(page)))
    await page.screenshot({ path: '/tmp/dogfood-mr/MR1/shots/20-notice-bottom.png' })
    await browser.close()
  }
  {
    const { browser, page } = await L.open({ viewport: { width: 520, height: 600 } })
    await L.click(page, 'EX-00001', 'applicant'); await L.click(page, 'EX-00003', 'note', ['Control'])
    await page.keyboard.press('Control+c'); await page.waitForTimeout(150)
    console.log('narrow, right pinned', JSON.stringify(await nb(page)))
    await page.screenshot({ path: '/tmp/dogfood-mr/MR1/shots/20-notice-narrow.png' })
    await page.keyboard.press('Control+x'); await page.waitForTimeout(150)
    await browser.close()
  }
})()
