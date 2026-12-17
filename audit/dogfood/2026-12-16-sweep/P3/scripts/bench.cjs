// 本番ビルドで主要な操作の時間を測る。node bench.cjs <url> <label>
const { open, metrics, heap, settle, openColumnMenu, clickMenuItem } = require('./lib.cjs')

const PAGE_HELPERS = () => {
  window.__visIds = () => {
    const body = document.querySelector('.ssg-root [role=grid]') || document.querySelector('.ssg-root')
    const cells = [...document.querySelectorAll('.ssg-body-cell[data-ssg-col-key="id"]')]
      .filter((c) => !c.closest('.ssg-pinned-row') && !c.closest('.ssg-total-row'))
    const top = (document.querySelector('[role=columnheader]')?.getBoundingClientRect().bottom ?? 0)
    return cells.map((c) => ({ t: c.getBoundingClientRect().top, v: c.textContent }))
      .filter((x) => x.t >= top - 1 && x.t < window.innerHeight)
      .sort((a, b) => a.t - b.t).map((x) => x.v)
  }
  window.__firstId = () => (window.__visIds()[0] ?? null)
  window.__rowCount = () => {
    const el = [...document.querySelectorAll('.ssg-root *')].find((e) => e.children.length === 0 && /^行 [\d,]+ \/ [\d,]+$/.test(e.textContent.trim()))
    return el ? el.textContent.trim() : null
  }
  window.__cellText = (id, key) => {
    const cells = [...document.querySelectorAll('.ssg-body-cell[data-ssg-col-key="id"]')].filter((c) => !c.closest('.ssg-pinned-row') && c.textContent === String(id))
    if (!cells.length) return null
    const row = cells[0].closest('[role=row]')
    const ri = row.getAttribute('aria-rowindex')
    const target = document.querySelector(`[role=row][aria-rowindex="${ri}"] .ssg-body-cell[data-ssg-col-key="${key}"]`)
    return target ? target.textContent : null
  }
  window.__cellBox = (id, key) => {
    const cells = [...document.querySelectorAll('.ssg-body-cell[data-ssg-col-key="id"]')].filter((c) => !c.closest('.ssg-pinned-row') && c.textContent === String(id))
    const row = cells[0].closest('[role=row]')
    const ri = row.getAttribute('aria-rowindex')
    const r = document.querySelector(`[role=row][aria-rowindex="${ri}"] .ssg-body-cell[data-ssg-col-key="${key}"]`).getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  }
  window.__visCols = () => [...new Set([...document.querySelectorAll('.ssg-body-cell[data-ssg-col-key]')].filter((c) => { const r = c.getBoundingClientRect(); return r.right > 0 && r.left < window.innerWidth }).map((c) => c.getAttribute('data-ssg-col-key')))].join(',')
  // 長いタスクとフレームの記録
  window.__lt = []
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(e.duration) }).observe({ type: 'longtask', buffered: false })
  window.__frames = null
  window.__startFrames = () => { window.__frames = []; let last = performance.now(); const f = (t) => { if (!window.__frames) return; window.__frames.push(t - last); last = t; requestAnimationFrame(f) }; requestAnimationFrame(f) }
  window.__stopFrames = () => { const fr = window.__frames; window.__frames = null; return fr }
}

async function measure(page, cdp, action, done, arg) {
  await page.evaluate(() => { window.__lt = [] })
  const m0 = await metrics(cdp)
  const t0 = Date.now()
  await action()
  await page.waitForFunction(done, arg, { polling: 'raf', timeout: 180000 })
  await settle(page, 2)
  const wall = Date.now() - t0
  const m1 = await metrics(cdp)
  const lt = await page.evaluate(() => window.__lt.slice())
  return {
    wall,
    script: Math.round((m1.ScriptDuration - m0.ScriptDuration) * 1000),
    task: Math.round((m1.TaskDuration - m0.TaskDuration) * 1000),
    maxLongTask: Math.round(Math.max(0, ...lt)),
  }
}

;(async () => {
  const url = process.argv[2]
  const label = process.argv[3] || url
  const only = process.argv[4] ? process.argv[4].split(',') : null
  const want = (k) => !only || only.includes(k)
  const { browser, page, cdp, consoleLog } = await open(url, { width: 1400, height: 900 })
  await page.addInitScript(PAGE_HELPERS)
  const R = { label }
  const tNav = Date.now()
  await page.goto(url)
  await page.waitForFunction(() => window.__firstId && window.__firstId() === '1', null, { polling: 'raf', timeout: 180000 })
  R.load = { wall: Date.now() - tNav, ...(await page.evaluate(() => {
    const mark = performance.getEntriesByName('data-ready')[0]
    return { dataMs: Math.round(window.__dataMs), firstCellAt: Math.round(performance.now()), gridAfterData: Math.round(performance.now() - mark.startTime) }
  })) }
  await page.waitForTimeout(1500) // 先読みなど暇なときの処理を待つ
  R.ver = await page.evaluate(() => document.querySelector('.ver')?.textContent)
  R.heapAfterLoadMB = Math.round((await heap(cdp)) / 1e6)
  const body = await page.locator('.ssg-body-cell[data-ssg-col-key="temp"]').nth(3).boundingBox()

  // 1 セルの編集の確定
  if (want('edit')) {
    const id = await page.evaluate(() => window.__visIds()[2])
    const p = await page.evaluate(([i]) => window.__cellBox(i, 'temp'), [id])
    await page.mouse.click(p.x, p.y)
    await settle(page)
    await page.keyboard.type('33.3')
    await settle(page)
    R.editCommit = await measure(page, cdp, () => page.keyboard.press('Enter'), ([i]) => window.__cellText(i, 'temp') === '33.3', [id])
    // 元に戻す
    R.undoEdit = await measure(page, cdp, () => page.keyboard.press('Control+z'), ([i]) => window.__cellText(i, 'temp') !== '33.3', [id])
  }

  // 1,000 セルの貼り付け + 元に戻す
  if (want('paste')) {
    const lines = []
    for (let r = 0; r < 100; r++) lines.push(Array.from({ length: 10 }, (_, c) => String(500 + r + c)).join('\t'))
    await page.evaluate((t) => navigator.clipboard.writeText(t), lines.join('\n'))
    const id = await page.evaluate(() => window.__visIds()[1])
    const before = await page.evaluate(([i]) => window.__cellText(i, 'humidity'), [id])
    const p = await page.evaluate(([i]) => window.__cellBox(i, 'humidity'), [id])
    await page.mouse.click(p.x, p.y)
    await settle(page)
    R.paste1000 = await measure(page, cdp, () => page.keyboard.press('Control+v'), ([i]) => window.__cellText(i, 'humidity') === '500', [id])
    R.undoPaste = await measure(page, cdp, () => page.keyboard.press('Control+z'), ([i, b]) => window.__cellText(i, 'humidity') === b, [id, before])
  }

  // Ctrl+End / Ctrl+Home
  if (want('ctrlEnd')) {
    R.ctrlEnd = await measure(page, cdp, () => page.keyboard.press('Control+End'), () => window.__visIds().includes('1000000'))
    R.ctrlHome = await measure(page, cdp, () => page.keyboard.press('Control+Home'), () => window.__visIds()[0] === '1')
  }

  // 縦の大きな移動(ホイールで 40 万 px ずつ 10 回)
  if (want('vjump')) {
    await page.mouse.move(body.x + 20, body.y + 200)
    const res = []
    for (let i = 0; i < 10; i++) {
      const before = await page.evaluate(() => window.__firstId())
      res.push(await measure(page, cdp, () => page.mouse.wheel(0, i % 2 === 0 ? 400000 * (i + 1) / 2 : -200000), ([b]) => window.__firstId() !== b, [before]))
    }
    R.vJump = avg(res)
  }

  // 横の大きな移動(左右の端へ 10 回)
  if (want('hjump')) {
    await page.mouse.move(body.x + 20, body.y + 200)
    const res = []
    for (let i = 0; i < 10; i++) {
      const before = await page.evaluate(() => window.__visCols())
      res.push(await measure(page, cdp, () => page.mouse.wheel(i % 2 === 0 ? 4000 : -4000, 0), ([b]) => window.__visCols() !== b, [before]))
    }
    R.hJump = avg(res)
  }

  // 少しずつのスクロール(72px を 150 回、16ms ごと)
  if (want('smooth')) {
    await page.mouse.move(body.x + 20, body.y + 200)
    for (const dir of ['v', 'h']) {
      await page.evaluate(() => { window.__lt = []; window.__startFrames() })
      const m0 = await metrics(cdp)
      for (let i = 0; i < 150; i++) {
        await page.mouse.wheel(dir === 'h' ? (i < 75 ? 40 : -40) : 0, dir === 'v' ? 72 : 0)
        await page.waitForTimeout(16)
      }
      await settle(page, 3)
      const m1 = await metrics(cdp)
      const fr = await page.evaluate(() => window.__stopFrames())
      const lt = await page.evaluate(() => window.__lt.slice())
      R[dir === 'v' ? 'smoothV' : 'smoothH'] = {
        scriptPerEvent: +(((m1.ScriptDuration - m0.ScriptDuration) * 1000) / 150).toFixed(2),
        taskPerEvent: +(((m1.TaskDuration - m0.TaskDuration) * 1000) / 150).toFixed(2),
        frames: fr.length, over33: fr.filter((d) => d > 33.4).length, over50: fr.filter((d) => d > 50).length,
        p95frame: Math.round(fr.slice().sort((a, b) => a - b)[Math.floor(fr.length * 0.95)] || 0),
        maxLongTask: Math.round(Math.max(0, ...lt)),
      }
    }
  }

  // 全件の並べ替え(温度の降順)と解除
  if (want('sort')) {
    await page.keyboard.press('Control+Home').catch(() => {})
    await settle(page, 3)
    const before = await page.evaluate(() => window.__firstId())
    await openColumnMenu(page, 'temp')
    R.sortDesc = await measure(page, cdp, () => clickMenuItem(page, /降順で並び替え/), ([b]) => window.__firstId() !== b, [before])
    const b2 = await page.evaluate(() => window.__firstId())
    await openColumnMenu(page, 'sensor')
    R.sortAscText = await measure(page, cdp, () => clickMenuItem(page, /昇順で並び替え/), ([b]) => window.__firstId() !== b, [b2])
  }

  // 列フィルター(温度 >= 40)
  if (want('filter')) {
    const before = await page.evaluate(() => window.__rowCount())
    await openColumnMenu(page, 'temp')
    await clickMenuItem(page, /^フィルター/)
    const input = page.locator('.ssg-filter-popover input.ssg-filter-input').first()
    await input.waitFor()
    await input.click()
    await page.keyboard.type('40')
    const apply = await page.locator('.ssg-filter-popover .ssg-filter-btn-primary').boundingBox()
    R.columnFilter = await measure(page, cdp, () => page.mouse.click(apply.x + apply.width / 2, apply.y + apply.height / 2), ([b]) => window.__rowCount() !== b, [before])
    R.columnFilter.result = await page.evaluate(() => window.__rowCount())
  }

  // 全体の検索(グローバルフィルター)
  if (want('global')) {
    const before = await page.evaluate(() => window.__rowCount())
    const gi = page.locator('input[aria-label="グローバルフィルター"]')
    await gi.click()
    R.globalFilter = await measure(page, cdp, () => page.keyboard.type('S-1234'), ([b]) => window.__rowCount() !== b && !document.querySelector('.ssg-filtering-overlay,[class*=filtering]'), [before])
    R.globalFilter.result = await page.evaluate(() => window.__rowCount())
  }

  R.heapEndMB = Math.round((await heap(cdp)) / 1e6)
  const errs = consoleLog.filter((l) => !/React DevTools/.test(l))
  if (errs.length) R.console = errs.slice(0, 10)
  console.log(JSON.stringify(R))
  await browser.close()
})().catch((e) => { console.error('BENCH FAIL', e.message.slice(0, 600)); process.exit(1) })

function avg(list) {
  const o = {}
  for (const k of Object.keys(list[0])) o[k] = Math.round(list.reduce((s, x) => s + x[k], 0) / list.length)
  o.max = Math.max(...list.map((x) => x.wall))
  return o
}
