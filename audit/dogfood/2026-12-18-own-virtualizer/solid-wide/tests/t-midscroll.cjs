// 動いている途中のフレームを数える: 横のスクロール・幅のドラッグ・フィルターの一覧のスクロールの間、
// 毎フレームの描いた後(rAF → MessageChannel)に、中央のペインの見えている所が見出しと本体のセルで埋まっているか、
// 見出しと本体の同じ列の位置がそろっているかを測る。
// 使い方: node t-midscroll.cjs <url> <label> <dsf> <out.json>
const { chromium } = require('playwright')
const { INIT_SCRIPT } = require('./lib.cjs')
const fs = require('fs')

const [url, label, dsfArg, outPath] = process.argv.slice(2)
const dsf = Number(dsfArg || 1)

const SAMPLER = `
(() => {
  const measure = () => {
    const root = document.querySelector('.ssg-root')
    if (!root) return { none: 1 }
    const sc = root.querySelector('.ssg-scroll-container')
    const scr = sc.getBoundingClientRect()
    const last = (pane) => { const r = [...root.querySelectorAll('.ssg-header-row[data-pane="' + pane + '"]')]; return r.length ? r[r.length - 1] : null }
    const lr = last('left'), cr = last('center'), rr = last('right')
    const lrr = lr && lr.getBoundingClientRect(), crr = cr && cr.getBoundingClientRect(), rrr = rr && rr.getBoundingClientRect()
    const viewL = scr.left + sc.clientLeft, viewR = viewL + sc.clientWidth
    const visL = Math.max(viewL, lrr && lrr.width > 0 ? lrr.right : -Infinity)
    const visR = Math.min(viewR, rrr && rrr.width > 0 ? rrr.left : Infinity, crr ? crr.right : Infinity)
    const gapPx = (iv) => {
      iv = iv.map(([a, b]) => [Math.max(a, visL), Math.min(b, visR)]).filter(([a, b]) => b - a > 0.01).sort((x, y) => x[0] - y[0])
      let cur = visL, sum = 0
      for (const [a, b] of iv) { if (a - cur > 0.75) sum += a - cur; cur = Math.max(cur, b) }
      if (visR - cur > 0.75) sum += visR - cur
      return sum
    }
    const hcells = cr ? [...cr.querySelectorAll('[role="columnheader"][data-ssg-col-key]')] : []
    const hmap = new Map()
    const hiv = hcells.map((c) => { const b = c.getBoundingClientRect(); hmap.set(c.getAttribute('data-ssg-col-key'), b); return [b.left, b.right] })
    const headerBottom = crr ? crr.bottom : scr.top
    const bodyBottom = scr.top + sc.clientTop + sc.clientHeight
    let row = null
    for (const r of root.querySelectorAll('.ssg-body-row[data-pane="center"]')) {
      const b = r.getBoundingClientRect()
      if (b.bottom > headerBottom + 4 && b.top < bodyBottom - 4 && b.height > 0) { row = r; break }
    }
    let bodyGap = 0, misX = 0, misW = 0, bodyN = 0
    if (row) {
      const cells = [...row.querySelectorAll('.ssg-body-cell[data-ssg-col-key]')]
      bodyN = cells.length
      const biv = cells.map((c) => {
        const b = c.getBoundingClientRect()
        const h = hmap.get(c.getAttribute('data-ssg-col-key'))
        if (h && b.right > visL && b.left < visR) { misX = Math.max(misX, Math.abs(h.left - b.left)); misW = Math.max(misW, Math.abs(h.width - b.width)) }
        return [b.left, b.right]
      })
      bodyGap = visR > visL ? gapPx(biv) : 0
    }
    const out = { sl: Math.round(sc.scrollLeft), hGap: visR > visL ? Math.round(gapPx(hiv) * 10) / 10 : 0, bGap: Math.round(bodyGap * 10) / 10, misX: Math.round(misX * 10) / 10, misW: Math.round(misW * 10) / 10, hN: hcells.length, bN: bodyN }
    const list = document.querySelector('.ssg-filter-list')
    if (list) {
      const lb = list.getBoundingClientRect()
      const opts = [...list.querySelectorAll('.ssg-filter-option')].map((o) => { const b = o.getBoundingClientRect(); return [b.top, b.bottom] }).map(([a, b]) => [Math.max(a, lb.top), Math.min(b, lb.bottom)]).filter(([a, b]) => b - a > 0.01).sort((x, y) => x[0] - y[0])
      const lo = lb.top, hi = Math.min(lb.bottom, lb.top + Math.max(0, list.scrollHeight - list.scrollTop))
      let cur = lo, sum = 0
      for (const [a, b] of opts) { if (a - cur > 0.75) sum += a - cur; cur = Math.max(cur, b) }
      if (hi - cur > 0.75) sum += hi - cur
      out.lst = Math.round(list.scrollTop)
      out.lGap = Math.round(sum * 10) / 10
      out.lN = opts.length
    }
    return out
  }
  window.__measure = measure
  window.__startSampler = () => {
    const frames = []
    let on = true
    const tick = () => {
      if (!on) return
      const ch = new MessageChannel()
      ch.port1.onmessage = () => { frames.push(measure()) }
      ch.port2.postMessage(0)
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    window.__stopSampler = () => { on = false; return frames }
  }
})()
`

function summarize(frames) {
  const s = { frames: frames.length, hGapFrames: 0, bGapFrames: 0, lGapFrames: 0, maxHGap: 0, maxBGap: 0, maxLGap: 0, sumHGap: 0, sumBGap: 0, misFrames: 0, maxMisX: 0, maxMisW: 0, avgHN: 0, avgBN: 0 }
  let hn = 0
  for (const f of frames) {
    if (f.none) continue
    if (f.hGap > 0) s.hGapFrames++
    if (f.bGap > 0) s.bGapFrames++
    if (f.lGap > 0) s.lGapFrames++
    s.maxHGap = Math.max(s.maxHGap, f.hGap)
    s.maxBGap = Math.max(s.maxBGap, f.bGap)
    s.maxLGap = Math.max(s.maxLGap, f.lGap || 0)
    s.sumHGap += f.hGap
    s.sumBGap += f.bGap
    if (f.misX > 0.5 || f.misW > 0.5) s.misFrames++
    s.maxMisX = Math.max(s.maxMisX, f.misX)
    s.maxMisW = Math.max(s.maxMisW, f.misW)
    hn++
    s.avgHN += f.hN
    s.avgBN += f.bN
  }
  if (hn) { s.avgHN = Math.round((s.avgHN / hn) * 10) / 10; s.avgBN = Math.round((s.avgBN / hn) * 10) / 10 }
  s.sumHGap = Math.round(s.sumHGap)
  s.sumBGap = Math.round(s.sumBGap)
  return s
}

async function settle(page) { return page.evaluate(() => window.__settle()) }

async function centerPoint(page) {
  return page.evaluate(() => {
    const sc = document.querySelector('.ssg-scroll-container')
    const b = sc.getBoundingClientRect()
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 }
  })
}

module.exports = { SAMPLER, summarize }
if (require.main === module) (async () => {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: dsf })
  await context.addInitScript(INIT_SCRIPT)
  await context.addInitScript(SAMPLER)
  const page = await context.newPage()
  const logs = []
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text()}`) })
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`))
  await page.goto(url)
  await page.waitForSelector('.ssg-root [role="columnheader"]')
  await settle(page)
  const results = {}
  const run = async (name, fn) => {
    await page.evaluate(() => window.__startSampler())
    const t0 = Date.now()
    await fn()
    await settle(page)
    const frames = await page.evaluate(() => window.__stopSampler())
    results[name] = { ms: Date.now() - t0, ...summarize(frames) }
    console.log(label, name, JSON.stringify(results[name]))
  }
  const c = await centerPoint(page)
  await page.mouse.move(c.x, c.y)

  await run('wheel-fast-right', async () => { for (let i = 0; i < 80; i++) { await page.mouse.wheel(120, 0); await page.waitForTimeout(8) } })
  await run('wheel-fast-left', async () => { for (let i = 0; i < 80; i++) { await page.mouse.wheel(-120, 0); await page.waitForTimeout(8) } })
  await run('wheel-fling', async () => { for (let i = 0; i < 8; i++) { await page.mouse.wheel(2600, 0); await page.waitForTimeout(16) } for (let i = 0; i < 8; i++) { await page.mouse.wheel(-2600, 0); await page.waitForTimeout(16) } })
  await run('wheel-diagonal', async () => { for (let i = 0; i < 60; i++) { await page.mouse.wheel(150, 400); await page.waitForTimeout(8) } for (let i = 0; i < 60; i++) { await page.mouse.wheel(-150, -400); await page.waitForTimeout(8) } })
  await run('teleport-per-frame', async () => {
    await page.evaluate(() => new Promise((resolve) => {
      const sc = document.querySelector('.ssg-scroll-container')
      let seed = 12345
      const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff }
      let n = 0
      const step = () => {
        if (n++ >= 90) return resolve()
        sc.scrollLeft = Math.floor(rnd() * (sc.scrollWidth - sc.clientWidth))
        requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    }))
  })
  await run('teleport-then-back', async () => {
    await page.evaluate(() => new Promise((resolve) => {
      const sc = document.querySelector('.ssg-scroll-container')
      const xs = [0, sc.scrollWidth, 0, 8000, 8100, 200, sc.scrollWidth - 3000, 0]
      let n = 0
      const step = () => { if (n >= xs.length) return resolve(); sc.scrollLeft = xs[n++]; requestAnimationFrame(step) }
      requestAnimationFrame(step)
    }))
  })
  // 幅のドラッグの途中(中央のペインのある列の見出しの右端のつまみ)
  await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollLeft = 2400 })
  await settle(page)
  const handle = await page.evaluate(() => {
    const cr = [...document.querySelectorAll('.ssg-header-row[data-pane="center"]')].pop()
    const sc = document.querySelector('.ssg-scroll-container').getBoundingClientRect()
    const cells = [...cr.querySelectorAll('[role="columnheader"][data-ssg-col-key]')].filter((h) => { const b = h.getBoundingClientRect(); return b.left > sc.left + 300 && b.right < sc.left + 900 })
    const h = cells[0]
    const r = h.querySelector('.ssg-header-resize').getBoundingClientRect()
    return { key: h.getAttribute('data-ssg-col-key'), x: r.left + r.width / 2, y: r.top + r.height / 2 }
  })
  await run('resize-drag', async () => {
    await page.mouse.move(handle.x, handle.y)
    await page.mouse.down()
    for (let i = 1; i <= 40; i++) { await page.mouse.move(handle.x + i * 10, handle.y); await page.waitForTimeout(8) }
    for (let i = 39; i >= -10; i--) { await page.mouse.move(handle.x + i * 10, handle.y); await page.waitForTimeout(8) }
    await page.mouse.up()
  })
  // 幅を変えた後に横へ流す
  await page.mouse.move(c.x, c.y)
  await run('after-resize-wheel', async () => { for (let i = 0; i < 40; i++) { await page.mouse.wheel(200, 0); await page.waitForTimeout(8) } })
  // ウィンドウの大きさを続けて変える
  await run('viewport-resize', async () => {
    for (const w of [1300, 1100, 900, 700, 900, 1200, 1600, 1400]) { await page.setViewportSize({ width: w, height: 800 }); await page.waitForTimeout(30) }
  })
  // 得意先の set フィルターの一覧
  await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollLeft = 0 })
  await settle(page)
  const ch = page.locator('[role="columnheader"][data-ssg-col-key="customer"]').first()
  await ch.hover()
  await ch.locator('button[aria-haspopup="menu"]').click()
  await page.locator('.ssg-menu-item', { hasText: 'フィルター…' }).first().click()
  await page.waitForSelector('.ssg-filter-list .ssg-filter-option')
  await settle(page)
  const lb = await page.evaluate(() => { const b = document.querySelector('.ssg-filter-list').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 } })
  await page.mouse.move(lb.x, lb.y)
  await run('filter-wheel-fast', async () => { for (let i = 0; i < 80; i++) { await page.mouse.wheel(0, 300); await page.waitForTimeout(8) } for (let i = 0; i < 80; i++) { await page.mouse.wheel(0, -300); await page.waitForTimeout(8) } })
  await run('filter-teleport-per-frame', async () => {
    await page.evaluate(() => new Promise((resolve) => {
      const l = document.querySelector('.ssg-filter-list')
      let seed = 777
      const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff }
      let n = 0
      const step = () => { if (n++ >= 60) return resolve(); l.scrollTop = Math.floor(rnd() * (l.scrollHeight - l.clientHeight)); requestAnimationFrame(step) }
      requestAnimationFrame(step)
    }))
  })
  await run('filter-type-search', async () => {
    const inp = page.locator('.ssg-filter-popover .ssg-filter-input').first()
    await inp.click()
    await inp.pressSequentially('顧客1', { delay: 30 })
    await page.evaluate(() => { const l = document.querySelector('.ssg-filter-list'); l.scrollTop = l.scrollHeight })
    await page.waitForTimeout(50)
    for (let i = 0; i < 3; i++) await inp.press('Backspace', { delay: 30 })
  })
  await page.keyboard.press('Escape')
  await settle(page)
  fs.writeFileSync(outPath, JSON.stringify({ label, url, dsf, results, logs }, null, 1))
  console.log(label, 'logs', logs.length)
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })