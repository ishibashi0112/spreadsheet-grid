// 横のスクロールの JS の時間(本番のビルド)。CDP の Performance.getMetrics の ScriptDuration / LayoutDuration / RecalcStyleDuration の差を見る。
// 使い方: node t-perf.cjs <url> <label>
const { chromium } = require('playwright')
const { INIT_SCRIPT } = require('./lib.cjs')

const [url, label] = process.argv.slice(2)

;(async () => {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: 1 })
  await context.addInitScript(INIT_SCRIPT)
  const page = await context.newPage()
  await page.goto(url)
  await page.waitForSelector('.ssg-root [role="columnheader"]')
  await page.evaluate(() => window.__settle())
  const cdp = await context.newCDPSession(page)
  await cdp.send('Performance.enable')
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]))
  const measure = async (name, fn) => {
    await page.evaluate(() => window.__settle())
    const a = await metrics()
    const t0 = Date.now()
    await fn()
    const wall = Date.now() - t0
    const b = await metrics()
    const d = (k) => Math.round((b[k] - a[k]) * 1000)
    console.log(`${label}\t${name}\tscript=${d('ScriptDuration')}ms\tlayout=${d('LayoutDuration')}ms\tstyle=${d('RecalcStyleDuration')}ms\twall=${wall}ms`)
  }
  // 遠くへ飛ぶ(毎回 2 フレーム待つ)を 150 回
  await measure('teleport x150', () => page.evaluate(() => new Promise((resolve) => {
    const sc = document.querySelector('.ssg-scroll-container')
    let seed = 99
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff }
    let n = 0
    const step = () => {
      if (n++ >= 150) return resolve()
      sc.scrollLeft = Math.floor(rnd() * (sc.scrollWidth - sc.clientWidth))
      requestAnimationFrame(() => requestAnimationFrame(step))
    }
    step()
  })))
  // 少しずつ(1 フレームに 40px)を 300 フレーム
  await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollLeft = 0 })
  await measure('step40 x300', () => page.evaluate(() => new Promise((resolve) => {
    const sc = document.querySelector('.ssg-scroll-container')
    let n = 0
    const step = () => {
      if (n++ >= 300) return resolve()
      sc.scrollLeft += 40
      requestAnimationFrame(step)
    }
    step()
  })))
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })