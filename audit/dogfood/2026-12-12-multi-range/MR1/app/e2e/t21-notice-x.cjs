const L = require('./lib.cjs')
const nb = (page, rk, ck) => page.evaluate(([rk, ck]) => { const n = document.querySelector('.ssg-grid-notice'); const c = [...document.querySelectorAll(`[data-row-key="${rk}"] [data-ssg-col-key="${ck}"]`)].map((e) => e.getBoundingClientRect()).find((r) => r.width > 0); const r = n?.getBoundingClientRect(); const root = document.querySelector('.ssg-root').getBoundingClientRect(); return { notice: r && [r.left, r.right].map(Math.round), cell: c && [c.left, c.right].map(Math.round), root: [root.left, root.right].map(Math.round), pos: n && n.style.cssText } }, [rk, ck])
;(async () => {
  for (const w of [520, 800, 1100, 1400]) {
    for (const ck of ['note', 'id', 'dept']) {
      const { browser, page } = await L.open({ viewport: { width: w, height: 600 } })
      await L.click(page, 'EX-00001', ck === 'dept' ? 'id' : 'applicant'); await L.click(page, 'EX-00003', ck, ['Control'])
      await page.keyboard.press('Control+c'); await page.waitForTimeout(150)
      console.log(w, ck.padEnd(5), JSON.stringify(await nb(page, 'EX-00003', ck)))
      if (w === 800 && ck === 'note') await page.screenshot({ path: '/tmp/dogfood-mr/MR1/shots/21-notice-800-note.png' })
      await browser.close()
    }
  }
})()
