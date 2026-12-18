// 行グルーピングを入れた直後の本体の行の並びを前後で比べる。
// 使い方: node repro-group.cjs <URL> [回数]
const { chromium } = require('playwright')
const path = require('path')
const [url, nArg = '1'] = process.argv.slice(2)
const MAIN = '[data-testid=grid-panel] .ssg-root'
const settle = (page, o = {}) => page.evaluate(([r, o]) => window.__h.settle(r, o), [MAIN, o])
;(async () => {
  const browser = await chromium.launch()
  for (let i = 0; i < Number(nArg); i++) {
    const context = await browser.newContext({ viewport: { width: 1400, height: 900 } })
    await context.addInitScript({ path: path.join(__dirname, 'page-helpers.js') })
    const page = await context.newPage()
    await page.goto(url)
    await page.waitForSelector(MAIN + ' .ssg-scroll-container')
    await settle(page)
    await page.evaluate(() => { const sc = document.querySelector('[data-testid=grid-panel] .ssg-scroll-container'); sc.scrollTop = Number(process_top()); function process_top() { return 326 } ; sc.scrollLeft = 3000 })
    await settle(page)
    await page.locator('[data-testid=toggle-group]').click()
    await settle(page)
    const dump = async (tag) => page.evaluate((tag) => {
      const root = document.querySelector('[data-testid=grid-panel] .ssg-root')
      const sc = root.querySelector('.ssg-scroll-container')
      const scb = sc.getBoundingClientRect()
      const hb = root.querySelector('.ssg-header-row[data-pane=center]').getBoundingClientRect().bottom
      const rows = [...root.querySelectorAll('.ssg-body-row[data-pane=center]')].map((r) => {
        const b = r.getBoundingClientRect()
        return { a: r.getAttribute('aria-rowindex'), t: Math.round(b.top - hb), h: Math.round(b.height), tr: getComputedStyle(r).transform, op: getComputedStyle(r).opacity, txt: (r.textContent || '').slice(0, 14), anim: r.getAnimations().length }
      }).filter((x) => x.t + x.h > 0 && x.t < scb.bottom - hb).sort((a, b) => a.t - b.t)
      return { tag, top: sc.scrollTop, sh: sc.scrollHeight, rows }
    }, tag)
    const d1 = await dump('settled')
    await page.waitForTimeout(1500)
    const d2 = await dump('after1.5s')
    for (const d of [d1, d2]) console.log(i, d.tag, 'top', d.top, 'sh', d.sh, 'n', d.rows.length, d.rows.map((r) => `${r.a}@${r.t}/${r.h}${r.tr !== 'none' ? '~' + r.tr : ''}${r.op !== '1' ? ' op' + r.op : ''}${r.anim ? ' A' + r.anim : ''}`).join(' '))
    if (i === 0) await page.screenshot({ path: path.join(__dirname, 'results', 'group-' + url.split(':')[2].replace('/', '') + '.png') })
    await context.close()
  }
  await browser.close()
})()