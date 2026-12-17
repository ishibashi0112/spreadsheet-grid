// ライブ更新(1 秒ごとに 50 行)の間の主スレッドの負担と、操作の遅れ
// node livecost.cjs <url> <label> <scenario: plain|sort|group>
const { open, metrics, settle, openColumnMenu, clickMenuItem } = require('./lib.cjs')
;(async () => {
  const [url, label, scenario] = process.argv.slice(2)
  const { browser, page, cdp, consoleLog } = await open(url, { width: 1400, height: 900 })
  await page.addInitScript(() => {
    window.__lt = []
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(e.duration) }).observe({ type: 'longtask', buffered: true })
  })
  await page.goto(url)
  const cellOf = (key, n) => page.locator(`[role=row]:not(.ssg-pinned-row):not(.ssg-total-row) .ssg-body-cell[data-ssg-col-key="${key}"]`).nth(n)
  await cellOf('temp', 3).waitFor({ timeout: 180000 }); await settle(page, 5); await page.waitForTimeout(1000)
  if (scenario === 'sort') { await openColumnMenu(page, 'temp'); await clickMenuItem(page, /降順で並び替え/); await settle(page, 5); await page.waitForTimeout(3000) }
  if (scenario === 'group') { await page.locator('label:has-text("グループ化") input').check(); await page.locator('[data-ssg-group-row]').first().waitFor({ timeout: 60000 }); await settle(page, 5); await page.waitForTimeout(3000) }
  const ver = (await page.locator('text=/^\\d+\\.\\d+\\.\\d+/').first().innerText().catch(() => '?')).slice(0, 20)
  await page.locator('label:has-text("ライブ更新") input').check()
  await page.waitForTimeout(2500)
  // 10 秒の負担
  await page.evaluate(() => { window.__lt = [] })
  const m0 = await metrics(cdp); const w0 = Date.now()
  await page.waitForTimeout(10000)
  const m1 = await metrics(cdp); const wall = (Date.now() - w0) / 1000
  const lt = await page.evaluate(() => window.__lt.slice())
  // 操作の遅れ: セルを押して ↓ を 10 回(各キーの後に描画を待つ)
  const b = await cellOf('humidity', 2).boundingBox(); await page.mouse.click(b.x + 5, b.y + 5); await settle(page, 2)
  const keyMs = []
  for (let i = 0; i < 10; i++) { const s = Date.now(); await page.keyboard.press(i % 2 ? 'ArrowUp' : 'ArrowDown'); await settle(page, 2); keyMs.push(Date.now() - s) }
  keyMs.sort((a, c) => a - c)
  await page.locator('label:has-text("ライブ更新") input').uncheck()
  const r = {
    label, scenario, ver,
    busyPct: +(((m1.TaskDuration - m0.TaskDuration) / wall) * 100).toFixed(1),
    scriptPct: +(((m1.ScriptDuration - m0.ScriptDuration) / wall) * 100).toFixed(1),
    longtasks: lt.length, longtaskMax: Math.round(Math.max(0, ...lt)), longtaskSum: Math.round(lt.reduce((a, c) => a + c, 0)),
    keyMedianMs: keyMs[5], keyMaxMs: keyMs[9],
    console: consoleLog.filter((l) => !/DevTools/.test(l)).length,
  }
  console.log(JSON.stringify(r))
  await browser.close()
})().catch((e) => { console.error('LIVECOST FAIL', e.message); process.exit(1) })
