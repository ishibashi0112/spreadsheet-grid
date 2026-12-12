// ダーク・dsf 2 の見た目と、狭い幅での案内
const L = require('./lib.cjs')
;(async () => {
  for (const [name, url, vp] of [
    ['dark', 'http://localhost:5795/?mode=signal&theme=dark', { width: 1100, height: 700 }],
    ['narrow', 'http://localhost:5795/?mode=signal', { width: 390, height: 700 }],
    ['react-dark', 'http://localhost:5775/?theme=dark', { width: 1100, height: 700 }],
  ]) {
    const { browser, page, logs } = await L.openApp(url, { viewport: vp, dsf: 2 })
    const c = (r, k) => L.cell(page, r, k)
    if (name === 'narrow') {
      await L.click(page, await c('S00003', 'date'))
      await L.drag(page, await c('S00005', 'store'), await c('S00006', 'store'), 'Control')
      await page.keyboard.press('Control+c')
      await page.waitForTimeout(300)
    } else {
      await L.drag(page, await c('S00002', 'store'), await c('S00005', 'slot'))
      await L.drag(page, await c('S00004', 'staff'), await c('S00007', 'hours'), 'Control')
      await L.click(page, await L.rowHeader(page, 'S00009'), 'Control')
      await L.click(page, await c('S00011', 'id'), 'Control')
      await L.drag(page, await c('S00012', 'date'), await c('S00013', 'store'), 'Control')
      await page.keyboard.press('Control+c')
      await page.waitForTimeout(300)
    }
    await page.mouse.move(5, 5)
    await page.waitForTimeout(300)
    await page.screenshot({ path: `/tmp/dogfood-mr/MR5/shots/look-${name}.png` })
    const notice = await page.evaluate(() => { const n = document.querySelector('.ssg-grid-notice'); if (!n) return null; const b = n.getBoundingClientRect(); return { text: n.textContent, x: b.x, y: b.y, w: b.width, h: b.height, vw: innerWidth } })
    console.log(name, JSON.stringify(notice), logs.length)
    await browser.close()
  }
})().catch((e) => { console.error(e); process.exit(1) })
