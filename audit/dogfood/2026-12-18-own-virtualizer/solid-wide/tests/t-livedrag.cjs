// 列のドラッグ(ghost / live)で、端の近くで止めて横へ自動で流しながら運ぶ。途中のフレームの欠けと、離した後の列の並び・固定を前と後で比べる。
// 使い方: node t-livedrag.cjs <url> <label> <dsf> <out.json>
const { chromium } = require('playwright')
const { INIT_SCRIPT } = require('./lib.cjs')
const { SAMPLER, summarize } = require('./t-midscroll.cjs')
const fs = require('fs')
const [url, label, dsfArg, outPath] = process.argv.slice(2)
const dsf = Number(dsfArg || 1)

async function settle(page) { return page.evaluate(() => window.__settle()) }
async function state(page) {
  return page.evaluate(() => {
    const keys = (pane) => [...document.querySelectorAll(`.ssg-header-row[data-pane="${pane}"] [role="columnheader"][data-ssg-col-key]`)].map((e) => e.getAttribute('data-ssg-col-key'))
    const sc = document.querySelector('.ssg-scroll-container')
    const st = window.__grid.getState()
    const order = (st.columnOrder || []).join(' ')
    return { sl: Math.round(sc.scrollLeft), left: keys('left').join(' '), right: keys('right').join(' '), centerVisible: keys('center').length, order: order.length > 300 ? order.slice(0, 300) : order, pinned: JSON.stringify(st.pinnedColumns || st.columnPinning || null), float: !!document.querySelector('.ssg-col-drag-float') }
  })
}
async function colsSummary(page) {
  // onColumnsChange で受け取った columns(App の signal)の並びは、列見出しの並びとして DOM から読めないので、ハンドルの getColIndex で主な列の番号を読む
  return page.evaluate(() => {
    const g = window.__grid
    const ks = ['code', 'name', 'customer', 'region', 's01', 's05', 'q03', 'c07', 'g12', 'm001', 'm050', 'm092', 'total', 'status']
    return ks.map((k) => `${k}:${g.getColIndex(k)}`).join(' ')
  })
}
async function grip(page, key) {
  const h = page.locator(`[role="columnheader"][data-ssg-col-key="${key}"]`).first()
  await h.hover()
  const b = await h.locator('.ssg-header-grip').boundingBox()
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

;(async () => {
  const browser = await chromium.launch()
  const results = {}
  for (const motion of ['ghost', 'live']) {
    const context = await browser.newContext({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: dsf })
    await context.addInitScript(INIT_SCRIPT)
    await context.addInitScript(SAMPLER)
    const page = await context.newPage()
    const logs = []
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text().slice(0, 200)}`) })
    page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`))
    await page.goto(url + (motion === 'live' ? '?drag=live' : ''))
    await page.waitForSelector('.ssg-root [role="columnheader"]')
    await settle(page)
    const sc = await page.evaluate(() => { const b = document.querySelector('.ssg-scroll-container').getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top } })
    const R = {}
    const step = async (name, fn) => {
      await page.evaluate(() => window.__startSampler())
      let err = null
      try { await fn() } catch (e) { err = String(e).slice(0, 200) }
      await settle(page)
      const frames = await page.evaluate(() => window.__stopSampler())
      R[name] = { err, sum: summarize(frames), cols: await colsSummary(page), ...(await state(page)) }
      console.log(label, motion, name, JSON.stringify(R[name]).slice(0, 400))
    }
    // 1) m001 を右へ運び、右の端の近くで 1.2 秒止めて流し、少し戻して離す
    await step('drag m001 to right edge, hold, drop', async () => {
      await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollLeft = 7000 })
      await settle(page)
      const key = await page.evaluate((l) => { const hs = [...document.querySelectorAll('.ssg-header-row[data-pane="center"] [role="columnheader"][data-ssg-col-key]')].map((h) => [h.getAttribute('data-ssg-col-key'), h.getBoundingClientRect().left]).filter(([, x]) => x > l + 300).sort((a, b) => a[1] - b[1]); return hs[0][0] }, sc.l)
      R.dragKey = key
      const p = await grip(page, key)
      await page.mouse.move(p.x, p.y)
      await page.mouse.down()
      for (let i = 1; i <= 20; i++) await page.mouse.move(p.x + ((sc.r - 220 - 30 - p.x) * i) / 20, p.y)
      const t0 = Date.now()
      while (Date.now() - t0 < 1200) { await page.mouse.move(sc.r - 250 + ((Date.now() / 50) % 2), p.y); await page.waitForTimeout(16) }
      for (let i = 1; i <= 10; i++) await page.mouse.move(sc.r - 250 - i * 30, p.y)
      await page.mouse.up()
    })
    // 2) 左の端の近くで止めて左へ流し、Esc で取り消す
    await step('drag m060 to left edge, hold, Esc', async () => {
      await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollLeft = 14000 })
      await settle(page)
      const p = await grip(page, 'm060')
      await page.mouse.move(p.x, p.y)
      await page.mouse.down()
      for (let i = 1; i <= 20; i++) await page.mouse.move(p.x - ((p.x - (sc.l + 330)) * i) / 20, p.y)
      const t0 = Date.now()
      while (Date.now() - t0 < 1000) { await page.mouse.move(sc.l + 330 + ((Date.now() / 50) % 2), p.y); await page.waitForTimeout(16) }
      await page.keyboard.press('Escape')
      await page.mouse.up()
    })
    // 3) 中央の列を右の固定のペインへ運ぶ(固定の変更)
    await step('drag m030 into right pinned pane', async () => {
      await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollLeft = 9000 })
      await settle(page)
      const p = await grip(page, 'm030')
      const tgt = await page.evaluate(() => { const h = document.querySelector('.ssg-header-row[data-pane="right"] [role="columnheader"][data-ssg-col-key="status"]').getBoundingClientRect(); return { x: h.left + h.width * 0.75, y: h.top + h.height / 2 } })
      await page.mouse.move(p.x, p.y)
      await page.mouse.down()
      for (let i = 1; i <= 24; i++) await page.mouse.move(p.x + ((tgt.x - p.x) * i) / 24, p.y)
      await page.waitForTimeout(100)
      await page.mouse.up()
    })
    // 4) 右の固定の列を中央の遠い所へ戻す
    await step('drag status from right pane to center', async () => {
      const p = await grip(page, 'status')
      await page.mouse.move(p.x, p.y)
      await page.mouse.down()
      for (let i = 1; i <= 24; i++) await page.mouse.move(p.x - ((p.x - (sc.l + 700)) * i) / 24, p.y)
      await page.waitForTimeout(100)
      await page.mouse.up()
    })
    // 5) 運んだ後に横へ流す
    await step('wheel after drags', async () => {
      await page.mouse.move((sc.l + sc.r) / 2, sc.t + 200)
      for (let i = 0; i < 30; i++) { await page.mouse.wheel(-300, 0); await page.waitForTimeout(8) }
    })
    results[motion] = { R, logs }
    await context.close()
  }
  fs.writeFileSync(outPath, JSON.stringify({ label, url, dsf, results }, null, 1))
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })