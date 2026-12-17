// 長く使ったとき: 操作を混ぜて続け、1 分ごとに GC 後のヒープ・DOM ノード・リスナーの数を記録する
// node longrun.cjs <url> <minutes> <outfile>
const fs = require('fs')
const { open, metrics, heap, settle, openColumnMenu, clickMenuItem } = require('./lib.cjs')

async function listenerCounts(cdp) {
  const out = {}
  for (const expr of ['window', 'document']) {
    const { result } = await cdp.send('Runtime.evaluate', { expression: expr })
    const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId })
    out[expr] = listeners.length
    const byType = {}
    for (const l of listeners) byType[l.type] = (byType[l.type] || 0) + 1
    out[expr + 'Types'] = byType
    await cdp.send('Runtime.releaseObject', { objectId: result.objectId })
  }
  return out
}

;(async () => {
  const url = process.argv[2]
  const minutes = Number(process.argv[3] || 10)
  const outFile = process.argv[4] || 'longrun.jsonl'
  const { browser, page, cdp, consoleLog } = await open(url, { width: 1400, height: 900 })
  await page.goto(url)
  await page.locator('.ssg-body-cell[data-ssg-col-key="temp"]').first().waitFor({ timeout: 180000 })
  await settle(page, 5)
  await page.waitForTimeout(1500)
  const rnd = (() => { let a = 12345; return () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff } })()
  const log = (o) => { fs.appendFileSync(outFile, JSON.stringify(o) + '\n'); console.log(JSON.stringify(o)) }
  const sample = async (minute, opsDone) => {
    const h = await heap(cdp)
    const m = await metrics(cdp)
    const l = await listenerCounts(cdp)
    log({ minute, opsDone, heapMB: +(h / 1e6).toFixed(1), nodes: m.Nodes, jsListeners: m.JSEventListeners, docs: m.Documents, window: l.window, document: l.document, windowTypes: l.windowTypes, documentTypes: l.documentTypes, consoleCount: consoleLog.length })
  }
  await sample(0, 0)
  // ライブ更新を入れる
  await page.locator('label:has-text("ライブ更新") input').check()
  const body = await page.locator('.ssg-body-cell[data-ssg-col-key="temp"]').nth(3).boundingBox()
  const center = { x: body.x + 300, y: body.y + 250 }
  const opsCount = {}
  const errors = []
  const ops = {
    async scrollSmallV() { await page.mouse.move(center.x, center.y); for (let i = 0; i < 30; i++) { await page.mouse.wheel(0, rnd() < 0.5 ? 72 : -72); await page.waitForTimeout(16) } },
    async scrollBigV() { await page.mouse.move(center.x, center.y); await page.mouse.wheel(0, (rnd() - 0.4) * 2_000_000); await page.waitForTimeout(150) },
    async scrollH() { await page.mouse.move(center.x, center.y); for (let i = 0; i < 20; i++) { await page.mouse.wheel(rnd() < 0.5 ? 120 : -120, 0); await page.waitForTimeout(16) } },
    async sort() {
      const keys = ['temp', 'power', 'site', 'battery', 'delta']
      await openColumnMenu(page, keys[Math.floor(rnd() * keys.length)])
      await clickMenuItem(page, rnd() < 0.5 ? /昇順で並び替え/ : /降順で並び替え/)
      await page.waitForTimeout(400)
    },
    async clearSortFilter() {
      // 並び替えとフィルターを外す(列メニューの「列のリセット」ではなく状態の復元で)
      await page.locator('button:has-text("状態を戻す")').click()
      await page.waitForTimeout(400)
    },
    async headerFilter() {
      const input = page.locator('input[aria-label="温度 ℃ のフィルター"]')
      if (!(await input.count())) return
      await input.click()
      await page.keyboard.press('Control+a')
      await page.keyboard.type(rnd() < 0.5 ? '>40' : '20..25')
      await page.keyboard.press('Enter')
      await page.waitForTimeout(500)
      await page.keyboard.press('Control+a')
      await page.keyboard.press('Backspace')
      await page.keyboard.press('Enter')
      await page.keyboard.press('Escape')
      await page.waitForTimeout(300)
    },
    async edit() {
      const cell = page.locator('.ssg-body-row .ssg-body-cell[data-ssg-col-key="humidity"], [role=row]:not(.ssg-pinned-row):not(.ssg-total-row) .ssg-body-cell[data-ssg-col-key="humidity"]').nth(2 + Math.floor(rnd() * 5))
      const b = await cell.boundingBox(); if (!b) return
      await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
      await page.keyboard.type(String(30 + Math.floor(rnd() * 50)))
      await page.keyboard.press('Enter')
      await page.waitForTimeout(200)
      if (rnd() < 0.5) { await page.keyboard.press('Control+z'); await page.waitForTimeout(200) }
    },
    async popup() {
      await openColumnMenu(page, ['humidity', 'line', 'note'][Math.floor(rnd() * 3)])
      await page.waitForTimeout(100)
      if (rnd() < 0.5) { await page.keyboard.press('Escape') } else {
        await clickMenuItem(page, /^フィルター/)
        await page.locator('.ssg-filter-popover').waitFor()
        await page.waitForTimeout(150)
        await page.keyboard.press('Escape')
      }
      await page.waitForTimeout(150)
    },
    async find() {
      const cell = page.locator('.ssg-body-cell[data-ssg-col-key="pressure"]').nth(3)
      const b = await cell.boundingBox(); if (!b) return
      await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
      await page.keyboard.press('Control+f')
      await page.waitForTimeout(150)
      await page.keyboard.type('S-12')
      await page.waitForTimeout(600)
      await page.keyboard.press('Enter'); await page.keyboard.press('Enter')
      await page.waitForTimeout(150)
      await page.keyboard.press('Escape')
      await page.waitForTimeout(150)
    },
    async group() {
      const box = page.locator('label:has-text("グループ化") input')
      await box.check()
      await page.waitForTimeout(1500)
      await page.locator('button:has-text("すべて折りたたむ")').click()
      await page.waitForTimeout(300)
      const chev = page.locator('.ssg-group-toggle, [aria-expanded]').filter({ hasNot: page.locator('xx') })
      await page.locator('button:has-text("すべて展開")').click()
      await page.waitForTimeout(800)
      await box.uncheck()
      await page.waitForTimeout(1200)
    },
    async detail() {
      const t = page.locator('.ssg-body-cell--detail-toggle button, .ssg-body-cell--detail-toggle [role=button]').nth(2 + Math.floor(rnd() * 4))
      if (!(await t.count())) return
      const b = await t.boundingBox(); if (!b) return
      await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
      await page.waitForTimeout(500)
      await page.mouse.move(center.x, center.y)
      await page.mouse.wheel(0, 300); await page.waitForTimeout(100); await page.mouse.wheel(0, -300)
      await page.waitForTimeout(200)
      const b2 = await t.boundingBox(); if (b2) await page.mouse.click(b2.x + b2.width / 2, b2.y + b2.height / 2)
      await page.waitForTimeout(300)
    },
    async keys() {
      const cell = page.locator('.ssg-body-cell[data-ssg-col-key="current"]').nth(4)
      const b = await cell.boundingBox(); if (!b) return
      await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
      for (const k of ['Control+End', 'Control+Home', 'PageDown', 'PageDown', 'ArrowRight', 'ArrowRight', 'Shift+ArrowDown', 'Shift+ArrowDown', 'Control+c', 'Escape']) { await page.keyboard.press(k); await page.waitForTimeout(80) }
    },
  }
  // 最初に並び替えもフィルターも無い状態を保存しておく
  await page.locator('button:has-text("状態を保存")').click()
  const names = Object.keys(ops)
  const t0 = Date.now()
  let nextSample = 1
  let done = 0
  while (Date.now() - t0 < minutes * 60_000) {
    const name = names[Math.floor(rnd() * names.length)]
    try { await ops[name](); opsCount[name] = (opsCount[name] || 0) + 1; done++ } catch (e) { errors.push(`${name}: ${e.message.split('\n')[0].slice(0, 200)}`); await page.keyboard.press('Escape').catch(() => {}) }
    if (Date.now() - t0 >= nextSample * 60_000) { await sample(nextSample, done); nextSample++ }
  }
  await page.locator('label:has-text("ライブ更新") input').uncheck()
  await page.locator('button:has-text("状態を戻す")').click()
  await page.waitForTimeout(2000)
  await sample('end(live off, state reset)', done)
  log({ opsCount, errors: errors.slice(0, 30), errorCount: errors.length, console: consoleLog.filter((l) => !/DevTools/.test(l)).slice(0, 40) })
  await browser.close()
})().catch((e) => { console.error('LONGRUN FAIL', e); process.exit(1) })
