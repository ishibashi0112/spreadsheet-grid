const { chromium } = require('playwright')
;(async () => {
  const port = process.argv[2]
  const browser = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] })
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 } })
  await page.goto(`http://127.0.0.1:${port}/?s=big&n=1000000`)
  await page.waitForSelector('.ssg-body-row')
  const info = await page.evaluate(() => {
    const s = document.querySelector('.ssg-scroll-container')
    const r = s.getBoundingClientRect()
    return { ow: s.offsetWidth, cw: s.clientWidth, oh: s.offsetHeight, ch: s.clientHeight, r: [r.x, r.y, r.width, r.height], sh: s.scrollHeight }
  })
  console.log(JSON.stringify(info))
  const [x, y, w, h] = info.r
  const sbw = info.ow - info.cw
  const sx = x + w - sbw / 2
  // つまみは上の端にあるはず
  const out = []
  for (const target of [0.3, 0.7, 1.0]) {
    await page.mouse.move(sx, y + 20)
    await page.evaluate(() => { const s = document.querySelector('.ssg-scroll-container'); s.scrollTop = 0 })
    await page.waitForTimeout(200)
    await page.mouse.move(sx, y + 22)
    await page.mouse.down()
    await page.mouse.move(sx, y + h * target, { steps: 15 })
    await page.mouse.up()
    await page.waitForTimeout(400)
    const st = await page.evaluate(() => {
      const s = document.querySelector('.ssg-scroll-container')
      const rows = [...document.querySelectorAll('[data-pane="center"].ssg-body-row')].map((r) => ({ a: Number(r.getAttribute('aria-rowindex')), t: Math.round(r.getBoundingClientRect().top), h: r.getBoundingClientRect().height })).sort((p, q) => p.t - q.t)
      const vis = rows.filter((r) => r.t >= 120 && r.t < 760)
      let gaps = 0
      for (let i = 1; i < vis.length; i++) if (vis[i].t !== vis[i - 1].t + vis[i - 1].h || vis[i].a !== vis[i - 1].a + 1) gaps++
      return { top: s.scrollTop, first: vis[0]?.a, last: vis[vis.length - 1]?.a, gaps }
    })
    out.push({ target, ...st })
  }
  console.log(port, JSON.stringify(out))
  await browser.close()
})()
